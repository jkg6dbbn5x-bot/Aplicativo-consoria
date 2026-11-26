import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialAccounts, type Channel, type Post, type SocialAccount, type User, type Video } from "@/lib/db/schema";
import { authSecret, env, integrations } from "@/lib/env";
import { decrypt, encrypt } from "@/lib/crypto";
import { freshVideoUrl } from "@/lib/video";
import { SocialAuthError, type Metrics, type PublishResult } from "./common";
import { instagramMetrics, publishFacebook, publishInstagram } from "./meta";
import { publishTikTok, tiktokRefresh } from "./tiktok";
import { googleRefresh, publishYouTube } from "./youtube";

export { SocialAuthError, RetryableError } from "./common";

export type OAuthProvider = "meta" | "tiktok" | "google";

export const providerOf = (c: Channel): OAuthProvider =>
  c === "instagram" || c === "facebook" ? "meta" : c === "tiktok" ? "tiktok" : "google";

/** A rede tem chaves configuradas (ou o modo demonstração simula a conexão). */
export function channelAvailable(c: Channel): "real" | "demo" | null {
  const i = integrations();
  const real = providerOf(c) === "meta" ? i.meta : providerOf(c) === "tiktok" ? i.tiktok : i.youtube;
  if (real) return "real";
  return env.demoMode ? "demo" : null;
}

export const redirectUri = (p: OAuthProvider) => `${env.appUrl}/api/oauth/${p}/callback`;

const stateKey = () => new TextEncoder().encode(authSecret());

export async function signState(userId: string, provider: OAuthProvider): Promise<string> {
  return new SignJWT({ sub: userId, p: provider })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(stateKey());
}

export async function verifyState(state: string, provider: OAuthProvider): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(state, stateKey());
    return payload.p === provider && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function saveAccount(
  userId: string,
  provider: Channel,
  data: { externalId: string; name: string; accessToken: string; refreshToken?: string | null; expiresAt?: Date | null; meta?: Record<string, unknown> },
) {
  const values = {
    userId,
    provider,
    externalId: data.externalId,
    name: data.name,
    accessToken: encrypt(data.accessToken),
    refreshToken: data.refreshToken ? encrypt(data.refreshToken) : null,
    expiresAt: data.expiresAt ?? null,
    meta: data.meta ?? {},
    status: "ok" as const,
    error: null,
    updatedAt: new Date(),
  };
  await db
    .insert(socialAccounts)
    .values(values)
    .onConflictDoUpdate({ target: [socialAccounts.userId, socialAccounts.provider], set: values });
}

export async function getAccounts(userId: string): Promise<SocialAccount[]> {
  return db.select().from(socialAccounts).where(eq(socialAccounts.userId, userId));
}

export async function getAccount(userId: string, provider: Channel): Promise<SocialAccount | null> {
  const [a] = await db
    .select()
    .from(socialAccounts)
    .where(and(eq(socialAccounts.userId, userId), eq(socialAccounts.provider, provider)))
    .limit(1);
  return a ?? null;
}

export const isDemoAccount = (a: SocialAccount) => a.meta?.demo === true;

/** Token válido, renovando automaticamente (TikTok e YouTube vencem em horas). */
async function validToken(a: SocialAccount): Promise<string> {
  const soon = Date.now() + 5 * 60 * 1000;
  if (a.expiresAt && a.expiresAt.getTime() < soon && a.refreshToken) {
    const refresh = decrypt(a.refreshToken);
    const t = a.provider === "tiktok" ? await tiktokRefresh(refresh) : await googleRefresh(refresh);
    await db
      .update(socialAccounts)
      .set({
        accessToken: encrypt(t.accessToken),
        refreshToken: t.refreshToken ? encrypt(t.refreshToken) : a.refreshToken,
        expiresAt: t.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(socialAccounts.id, a.id));
    return t.accessToken;
  }
  return decrypt(a.accessToken);
}

export async function markAccountError(a: SocialAccount, message: string) {
  await db.update(socialAccounts).set({ status: "erro", error: message, updatedAt: new Date() }).where(eq(socialAccounts.id, a.id));
}

/** Endereços públicos das artes (o Instagram baixa a imagem desses links). */
export function artVersion(post: Pick<Post, "title" | "slides" | "style" | "format">): string {
  const s = [post.title, post.style, post.format, ...post.slides].join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function artUrls(post: Post): string[] {
  const v = artVersion(post);
  const base = `${env.appUrl}/api/art/${post.id}`;
  if (post.format === "carrossel") {
    const n = Math.max(1, Math.min(10, post.slides.length || 1));
    return Array.from({ length: n }, (_, i) => `${base}?s=${i}&v=${v}`);
  }
  return [`${base}?v=${v}`];
}

export async function publishPost(post: Post, user: User, account: SocialAccount, video: Video | null): Promise<PublishResult> {
  if (isDemoAccount(account)) {
    // Conta simulada só publica de mentira no modo demonstração.
    if (!env.demoMode) throw new SocialAuthError("Conta de demonstração: conecte a conta real");
    return { externalId: `demo-${post.id.slice(0, 8)}` };
  }
  const token = await validToken(account);
  const input = {
    format: post.format,
    title: post.title,
    caption: post.caption,
    imageUrls: artUrls(post),
    videoUrl: video ? await freshVideoUrl(video) : null,
  };
  switch (post.channel) {
    case "instagram":
      return publishInstagram(account.externalId, token, input);
    case "facebook":
      return publishFacebook(account.externalId, token, input);
    case "tiktok":
      return publishTikTok(token, input);
    case "youtube":
      return publishYouTube(token, input);
  }
}

export async function fetchMetrics(post: Post, account: SocialAccount): Promise<Metrics | null> {
  if (isDemoAccount(account) || !post.externalId) return null;
  if (post.channel !== "instagram") return null;
  try {
    return await instagramMetrics(post.externalId, await validToken(account));
  } catch (e) {
    if (e instanceof SocialAuthError) await markAccountError(account, e.message);
    return null;
  }
}
