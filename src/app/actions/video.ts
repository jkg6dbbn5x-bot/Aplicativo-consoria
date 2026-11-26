"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, videos, type Channel, type Tone } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { generateCaption, generateScript } from "@/lib/ai";
import { CHANNEL_LABEL, TONES } from "@/lib/content";
import { fmtDM, fmtHour, fromInputValue } from "@/lib/dates";
import { profileOf, refreshVideo, startVideo } from "@/lib/video";
import type { ActionResult } from "./content";

const DURATIONS = [30, 45, 60];
const VIDEO_CHANNELS: Channel[] = ["instagram", "tiktok", "youtube", "facebook"];

export async function generateScriptAction(input: { topic: string; durationS: number; tone: Tone }) {
  const user = await requireUser();
  const r = await generateScript(
    profileOf(user),
    input.topic.slice(0, 140),
    DURATIONS.includes(input.durationS) ? input.durationS : 45,
    TONES.includes(input.tone) ? input.tone : "Consultivo",
    user.id,
  );
  return { script: r.value, source: r.source, warning: r.warning ?? null };
}

export async function createVideoAction(input: { topic: string; durationS: number; tone: Tone; script: string }): Promise<ActionResult & { id?: string }> {
  const user = await requireUser();
  const r = await startVideo(user, {
    topic: input.topic.slice(0, 140),
    durationS: DURATIONS.includes(input.durationS) ? input.durationS : 45,
    tone: TONES.includes(input.tone) ? input.tone : "Consultivo",
    script: input.script.slice(0, 4000),
  });
  revalidatePath("/app", "layout");
  if (!r.ok) return { ok: false, message: r.error };
  return { ok: true, id: r.video.id, message: "Vídeo em produção. Isso leva alguns minutos." };
}

export async function checkVideoAction(id: string) {
  const user = await requireUser();
  const [v] = await db.select().from(videos).where(and(eq(videos.id, id), eq(videos.userId, user.id))).limit(1);
  if (!v) return { status: "falhou" as const, error: "Vídeo não encontrado", videoUrl: null };
  const upd = await refreshVideo(v);
  return { status: upd.status, error: upd.error, videoUrl: upd.videoUrl };
}

export async function scheduleVideoAction(input: { videoId: string; channels: Channel[]; when: string }): Promise<ActionResult> {
  const user = await requireUser();
  const [v] = await db.select().from(videos).where(and(eq(videos.id, input.videoId), eq(videos.userId, user.id))).limit(1);
  if (!v) return { ok: false, message: "Vídeo não encontrado." };
  if (v.status === "falhou") return { ok: false, message: "Este vídeo falhou e não pode ser publicado." };
  const channels = input.channels.filter((c) => VIDEO_CHANNELS.includes(c));
  if (!channels.length) return { ok: false, message: "Escolha pelo menos um canal." };
  const when = fromInputValue(input.when);
  if (!when || when.getTime() < Date.now() - 60_000) return { ok: false, message: "Escolha um horário no futuro." };
  const cap = await generateCaption(profileOf(user), v.topic, v.tone, "post", channels[0], user.id);
  await db.insert(posts).values(
    channels.map((c) => ({
      userId: user.id,
      title: v.topic,
      format: "video" as const,
      channel: c,
      scheduledAt: when,
      status: "agendado" as const,
      caption: cap.value.caption,
      slides: [],
      tone: v.tone,
      source: "video" as const,
      videoId: v.id,
    })),
  );
  revalidatePath("/app", "layout");
  return {
    ok: true,
    message: `Vídeo agendado para ${fmtDM(when)} às ${fmtHour(when)} no ${channels.map((c) => CHANNEL_LABEL[c]).join(" + ")}.`,
  };
}
