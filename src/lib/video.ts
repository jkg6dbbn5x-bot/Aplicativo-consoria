import "server-only";
import { and, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { usageEvents, videos, type Tone, type User, type Video } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { PLANS, canOperate } from "@/lib/plans";
import { checkCompliance } from "@/lib/compliance";
import { spokenText, type Profile } from "@/lib/content";
import { addMonths, localParts, startOfMonth } from "@/lib/dates";
import { createHeygenVideo, getHeygenStatus } from "@/lib/heygen";

export const profileOf = (u: User): Profile => ({
  name: u.name,
  city: u.city,
  uf: u.uf,
  whatsapp: u.whatsapp,
  specialty: u.specialty,
  igHandle: u.igHandle,
});

/** Início do ciclo de créditos: período da assinatura no Stripe ou o mês corrente. */
export function cycle(u: User, now = new Date()): { start: Date; renewsAt: Date } {
  if (u.periodStart && u.periodEnd && now < u.periodEnd) return { start: u.periodStart, renewsAt: u.periodEnd };
  const { y, m } = localParts(now);
  const next = addMonths(y, m, 1);
  return { start: startOfMonth(y, m), renewsAt: startOfMonth(next.y, next.m) };
}

export async function videoUsage(u: User, now = new Date()) {
  const { start, renewsAt } = cycle(u, now);
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(videos)
    .where(and(eq(videos.userId, u.id), gte(videos.createdAt, start), ne(videos.status, "falhou")));
  const limit = PLANS[u.plan].videos;
  const used = row?.n ?? 0;
  return { used, limit, remaining: Math.max(0, limit - used), renewsAt };
}

/** Qual motor gera o vídeo deste consultor (ou null se ainda não dá para gerar). */
export function videoProvider(u: User): "heygen" | "demo" | null {
  if (env.heygen.apiKey && u.heygenAvatarId && u.heygenVoiceId && u.avatarConsentAt) return "heygen";
  if (env.demoMode) return "demo";
  return null;
}

export function avatarStatus(u: User): { ready: boolean; label: string } {
  const p = videoProvider(u);
  if (p === "heygen") return { ready: true, label: "Pronto para uso" };
  if (p === "demo") return { ready: true, label: "Avatar de demonstração" };
  if (!u.avatarConsentAt) return { ready: false, label: "Falta registrar o consentimento" };
  if (!env.heygen.apiKey) return { ready: false, label: "HeyGen não configurada" };
  return { ready: false, label: "Aguardando vínculo do avatar" };
}

type StartInput = { topic: string; durationS: number; tone: Tone; script: string };

export async function startVideo(u: User, input: StartInput): Promise<{ ok: true; video: Video } | { ok: false; error: string }> {
  if (!PLANS[u.plan].videos) return { ok: false, error: "Seu plano não inclui vídeos com avatar." };
  if (!canOperate(u.subscriptionStatus)) return { ok: false, error: "Assinatura inativa. Regularize para gerar vídeos." };
  const usage = await videoUsage(u);
  if (usage.remaining <= 0) return { ok: false, error: "Seus créditos de vídeo deste ciclo acabaram." };
  const violations = checkCompliance(input.script);
  if (violations.length) return { ok: false, error: `Roteiro bloqueado: ${violations.map((v) => v.title).join("; ")}.` };
  const provider = videoProvider(u);
  if (!provider) return { ok: false, error: "Seu avatar ainda não está configurado." };

  const [video] = await db
    .insert(videos)
    .values({
      userId: u.id,
      topic: input.topic,
      durationS: input.durationS,
      tone: input.tone,
      script: input.script,
      status: "gerando",
      provider,
    })
    .returning();

  if (provider === "heygen") {
    try {
      const providerId = await createHeygenVideo({
        avatarId: u.heygenAvatarId!,
        voiceId: u.heygenVoiceId!,
        text: spokenText(input.script),
        title: `${u.name} · ${input.topic}`,
      });
      const [upd] = await db.update(videos).set({ providerId }).where(eq(videos.id, video.id)).returning();
      return { ok: true, video: upd };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.update(videos).set({ status: "falhou", error: msg }).where(eq(videos.id, video.id));
      return { ok: false, error: `Não foi possível iniciar o vídeo: ${msg}` };
    }
  }
  return { ok: true, video };
}

const DEMO_RENDER_MS = 12_000;
const MAX_RENDER_MS = 3 * 60 * 60 * 1000;

/** Consulta o andamento de um vídeo em geração e grava o resultado. */
export async function refreshVideo(v: Video, now = new Date()): Promise<Video> {
  if (v.status !== "gerando") return v;
  const age = now.getTime() - v.createdAt.getTime();
  if (v.provider === "demo") {
    if (age < DEMO_RENDER_MS) return v;
    const [upd] = await db
      .update(videos)
      .set({ status: "pronto", completedAt: now })
      .where(and(eq(videos.id, v.id), eq(videos.status, "gerando")))
      .returning();
    return upd ?? v;
  }
  if (!v.providerId) return v;
  if (age > MAX_RENDER_MS) {
    const [upd] = await db.update(videos).set({ status: "falhou", error: "Tempo de geração esgotado" }).where(eq(videos.id, v.id)).returning();
    return upd ?? v;
  }
  try {
    const st = await getHeygenStatus(v.providerId);
    if (st.status === "completed") {
      const seconds = st.duration ?? v.durationS;
      const [upd] = await db
        .update(videos)
        .set({ status: "pronto", videoUrl: st.videoUrl ?? null, thumbnailUrl: st.thumbnailUrl ?? null, completedAt: now })
        .where(and(eq(videos.id, v.id), eq(videos.status, "gerando")))
        .returning();
      if (upd) {
        await db.insert(usageEvents).values({
          userId: v.userId,
          kind: "heygen",
          units: seconds,
          costUsd: (seconds / 60) * env.heygen.pricePerMinUsd,
        });
      }
      return upd ?? v;
    }
    if (st.status === "failed") {
      const [upd] = await db
        .update(videos)
        .set({ status: "falhou", error: st.error ?? "A HeyGen não conseguiu gerar o vídeo" })
        .where(eq(videos.id, v.id))
        .returning();
      return upd ?? v;
    }
  } catch (e) {
    console.error("[video] status", e);
  }
  return v;
}

/** URL atual do arquivo (os links da HeyGen expiram; pedimos um novo na hora de publicar). */
export async function freshVideoUrl(v: Video): Promise<string | null> {
  if (v.provider !== "heygen" || !v.providerId) return v.videoUrl;
  try {
    const st = await getHeygenStatus(v.providerId);
    if (st.videoUrl && st.videoUrl !== v.videoUrl) {
      await db.update(videos).set({ videoUrl: st.videoUrl }).where(eq(videos.id, v.id));
    }
    return st.videoUrl ?? v.videoUrl;
  } catch {
    return v.videoUrl;
  }
}
