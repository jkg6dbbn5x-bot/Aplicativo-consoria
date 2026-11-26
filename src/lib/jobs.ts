import "server-only";
import { and, eq, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, users, videos, type Post } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { canOperate } from "@/lib/plans";
import { CHANNEL_LABEL } from "@/lib/content";
import { generateScript } from "@/lib/ai";
import { profileOf, refreshVideo, startVideo } from "@/lib/video";
import { setSetting } from "@/lib/settings";
import {
  RetryableError,
  SocialAuthError,
  fetchMetrics,
  getAccount,
  markAccountError,
  publishPost,
} from "@/lib/social";

// O "agendador": chamado a cada poucos minutos (Vercel Cron, GitHub Actions ou
// o serviço cron do docker-compose). Cada etapa é independente e idempotente.

export type TickSummary = {
  publicados: number;
  falhas: number;
  manuais: number;
  adiados: number;
  videosIniciados: number;
  videosProntos: number;
  metricas: number;
  erros: string[];
};

const VIDEO_LEAD_HOURS = 36; // gera o vídeo até 36h antes do horário da publicação
const VIDEO_GRACE_HOURS = 3; // tolerância de atraso esperando o vídeo
const MAX_ATTEMPTS = 3;

async function step(name: string, fn: () => Promise<void>, s: TickSummary) {
  try {
    await fn();
  } catch (e) {
    console.error(`[agendador] etapa ${name}`, e);
    s.erros.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function runTick(now = new Date()): Promise<TickSummary> {
  const s: TickSummary = { publicados: 0, falhas: 0, manuais: 0, adiados: 0, videosIniciados: 0, videosProntos: 0, metricas: 0, erros: [] };
  await step("gerar vídeos", () => ensureVideos(now, s), s);
  await step("acompanhar vídeos", () => pollVideos(now, s), s);
  await step("vídeos atrasados", () => failOverdueVideos(now, s), s);
  await step("publicar", () => publishDue(now, s), s);
  await step("métricas", () => refreshMetrics(now, s), s);
  await setSetting("lastTick", { at: now.toISOString(), summary: s });
  return s;
}

/** Cria os vídeos com avatar dos posts aprovados que vão ao ar nas próximas horas. */
async function ensureVideos(now: Date, s: TickSummary) {
  const horizon = new Date(now.getTime() + VIDEO_LEAD_HOURS * 3600_000);
  const rows = await db
    .select()
    .from(posts)
    .where(and(eq(posts.format, "video"), eq(posts.status, "agendado"), isNull(posts.videoId), lte(posts.scheduledAt, horizon)))
    .orderBy(posts.scheduledAt)
    .limit(10);
  for (const p of rows) {
    const [user] = await db.select().from(users).where(eq(users.id, p.userId)).limit(1);
    if (!user) continue;
    const script = (await generateScript(profileOf(user), p.title, 45, p.tone, user.id)).value;
    const r = await startVideo(user, { topic: p.title, durationS: 45, tone: p.tone, script });
    if (r.ok) {
      await db.update(posts).set({ videoId: r.video.id, error: null }).where(eq(posts.id, p.id));
      s.videosIniciados++;
    } else {
      await db.update(posts).set({ status: "falhou", error: r.error }).where(eq(posts.id, p.id));
      s.falhas++;
    }
  }
}

async function pollVideos(now: Date, s: TickSummary) {
  const rows = await db.select().from(videos).where(eq(videos.status, "gerando")).limit(25);
  for (const v of rows) {
    const upd = await refreshVideo(v, now);
    if (upd.status === "pronto") s.videosProntos++;
  }
}

/** Posts de vídeo cujo vídeo falhou ou não ficou pronto a tempo. */
async function failOverdueVideos(now: Date, s: TickSummary) {
  const limit = new Date(now.getTime() - VIDEO_GRACE_HOURS * 3600_000);
  const failedVideos = db.select({ id: videos.id }).from(videos).where(eq(videos.status, "falhou"));
  const notReady = db.select({ id: videos.id }).from(videos).where(eq(videos.status, "gerando"));
  const res = await db
    .update(posts)
    .set({ status: "falhou", error: "O vídeo com avatar não ficou pronto a tempo" })
    .where(
      and(
        eq(posts.format, "video"),
        eq(posts.status, "agendado"),
        or(
          inArray(posts.videoId, failedVideos),
          and(lt(posts.scheduledAt, limit), or(isNull(posts.videoId), inArray(posts.videoId, notReady))),
        ),
      ),
    )
    .returning({ id: posts.id });
  s.falhas += res.length;
}

async function publishDue(now: Date, s: TickSummary) {
  // "Reserva" os posts vencidos para não publicar duas vezes se dois agendadores rodarem juntos.
  const claimed = await db.execute<{ id: string }>(sql`
    update posts set status = 'publicando', attempts = attempts + 1
    where id in (
      select p.id from posts p
      left join videos v on v.id = p.video_id
      where p.status = 'agendado' and p.scheduled_at <= ${now.toISOString()}::timestamptz
        and (p.format <> 'video' or v.status = 'pronto')
      order by p.scheduled_at
      limit 15
      for update of p skip locked
    )
    returning id`);
  const ids = Array.from(claimed as unknown as { id: string }[]).map((r) => r.id);
  for (const id of ids) {
    const [post] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (post) await processPost(post, now, s);
  }
}

/** Publica um post específico agora (botão "Publicar agora"). */
export async function publishOne(postId: string, userId: string): Promise<{ status: string; error: string | null }> {
  const now = new Date();
  const s: TickSummary = { publicados: 0, falhas: 0, manuais: 0, adiados: 0, videosIniciados: 0, videosProntos: 0, metricas: 0, erros: [] };
  const [claimed] = await db
    .update(posts)
    .set({ status: "publicando", attempts: sql`${posts.attempts} + 1`, scheduledAt: now, error: null })
    .where(and(eq(posts.id, postId), eq(posts.userId, userId), inArray(posts.status, ["agendado", "falhou", "manual", "rascunho"])))
    .returning();
  if (!claimed) return { status: "ignorado", error: "Este conteúdo não pode ser publicado agora." };
  if (claimed.format === "video") {
    const v = claimed.videoId ? (await db.select().from(videos).where(eq(videos.id, claimed.videoId)).limit(1))[0] : null;
    if (!v || v.status !== "pronto") {
      await db.update(posts).set({ status: "agendado" }).where(eq(posts.id, postId));
      return { status: "agendado", error: "O vídeo ainda não está pronto; ele será publicado assim que ficar pronto." };
    }
  }
  await processPost(claimed, now, s);
  const [after] = await db.select({ status: posts.status, error: posts.error }).from(posts).where(eq(posts.id, postId)).limit(1);
  return { status: after?.status ?? "desconhecido", error: after?.error ?? null };
}

async function processPost(post: Post, now: Date, s: TickSummary) {
  const label = CHANNEL_LABEL[post.channel];
  const fail = async (msg: string) => {
    await db.update(posts).set({ status: "falhou", error: msg }).where(eq(posts.id, post.id));
    s.falhas++;
  };
  const retry = async (msg: string) => {
    if (post.attempts >= MAX_ATTEMPTS) return fail(msg);
    await db
      .update(posts)
      .set({ status: "agendado", error: msg, scheduledAt: new Date(now.getTime() + 10 * 60_000) })
      .where(eq(posts.id, post.id));
    s.adiados++;
  };
  const done = async (externalId: string, url?: string) => {
    await db
      .update(posts)
      .set({ status: "publicado", externalId, externalUrl: url ?? null, publishedAt: now, error: null })
      .where(eq(posts.id, post.id));
    s.publicados++;
  };

  const [user] = await db.select().from(users).where(eq(users.id, post.userId)).limit(1);
  if (!user || !user.active || !canOperate(user.subscriptionStatus)) return fail("Assinatura inativa");
  if (user.publishMode === "assist") {
    await db.update(posts).set({ status: "manual", error: null }).where(eq(posts.id, post.id));
    s.manuais++;
    return;
  }
  const video = post.videoId ? (await db.select().from(videos).where(eq(videos.id, post.videoId)).limit(1))[0] ?? null : null;
  const account = await getAccount(user.id, post.channel);
  if (!account) {
    if (env.demoMode) return done(`demo-${post.id.slice(0, 8)}`);
    return fail(`Conta do ${label} não conectada. Conecte em Redes sociais.`);
  }
  if (account.status === "erro") return fail(`Falhou · reconectar conta do ${label}`);
  try {
    const r = await publishPost(post, user, account, video);
    await done(r.externalId, r.url);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof SocialAuthError) {
      await markAccountError(account, msg);
      return fail(`Falhou · reconectar conta do ${label}`);
    }
    if (e instanceof RetryableError) return retry(msg);
    return fail(msg);
  }
}

async function refreshMetrics(now: Date, s: TickSummary) {
  const since = new Date(now.getTime() - 30 * 86400_000);
  const stale = new Date(now.getTime() - 6 * 3600_000);
  const rows = await db
    .select()
    .from(posts)
    .where(
      and(
        eq(posts.status, "publicado"),
        eq(posts.channel, "instagram"),
        isNotNull(posts.externalId),
        gte(posts.publishedAt, since),
        or(isNull(posts.metricsAt), lt(posts.metricsAt, stale)),
      ),
    )
    .limit(20);
  for (const p of rows) {
    const account = await getAccount(p.userId, p.channel);
    const m = account ? await fetchMetrics(p, account) : null;
    await db
      .update(posts)
      .set({ metricsAt: now, ...(m ? { reach: m.reach, likes: m.likes, comments: m.comments } : {}) })
      .where(eq(posts.id, p.id));
    if (m) s.metricas++;
  }
}
