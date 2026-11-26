"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, users, type ArtStyle, type Channel, type Format, type Specialty, type Tone } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { generateCaption, generatePlan } from "@/lib/ai";
import { checkCompliance } from "@/lib/compliance";
import { CHANNEL_LABEL, IMAGE_FORMATS, SPECIALTIES, TONES, pickTopics, planSlots } from "@/lib/content";
import { fmtDM, fmtHour, fromInputValue, today } from "@/lib/dates";
import { PLANS, canOperate } from "@/lib/plans";
import { getAccounts } from "@/lib/social";
import { profileOf, videoUsage } from "@/lib/video";
import { publishOne } from "@/lib/jobs";

export type ActionResult = { ok: boolean; message: string };

const CHANNELS: Channel[] = ["instagram", "facebook", "tiktok", "youtube"];
const STYLES: ArtStyle[] = ["lilas", "noite", "claro"];
const refresh = () => revalidatePath("/app", "layout");

// ---------------------------------------------------------------- planejamento
export async function generatePlanAction(input: {
  specialty: Specialty;
  posts: number;
  videos: number;
  tone: Tone;
}): Promise<ActionResult> {
  const user = await requireUser();
  if (!canOperate(user.subscriptionStatus)) return { ok: false, message: "Assinatura inativa. Regularize para gerar conteúdo." };
  const specialty = SPECIALTIES.includes(input.specialty) ? input.specialty : user.specialty;
  const tone = TONES.includes(input.tone) ? input.tone : "Consultivo";
  const strategy = {
    posts: Math.min(5, Math.max(2, Math.round(input.posts))),
    videos: PLANS[user.plan].videos ? Math.min(3, Math.max(0, Math.round(input.videos))) : 0,
    tone,
  };
  await db.update(users).set({ strategy, specialty }).where(eq(users.id, user.id));

  const connected = (await getAccounts(user.id)).filter((a) => a.status === "ok").map((a) => a.provider);
  const slots = planSlots(strategy, today(), connected);
  const recent = (
    await db
      .select({ title: posts.title })
      .from(posts)
      .where(and(eq(posts.userId, user.id), gte(posts.scheduledAt, new Date(Date.now() - 45 * 86400_000)), ne(posts.status, "rascunho")))
  ).map((r) => r.title);
  const hints = pickTopics(specialty, slots.length, recent);
  const profile = { ...profileOf(user), specialty };
  const gen = await generatePlan(
    profile,
    tone,
    slots.map((s, i) => ({ ...s, topicHint: hints[i] })),
    recent,
    user.id,
  );

  await db.delete(posts).where(and(eq(posts.userId, user.id), eq(posts.status, "rascunho"), eq(posts.source, "plano")));
  const status = user.publishMode === "auto" ? "agendado" : "rascunho";
  if (slots.length) {
    await db.insert(posts).values(
      slots.map((s, i) => ({
        userId: user.id,
        title: gen.value[i].title,
        format: s.format,
        channel: s.channel,
        scheduledAt: s.date,
        status: status as "agendado" | "rascunho",
        caption: gen.value[i].caption,
        slides: gen.value[i].slides,
        style: STYLES[i % STYLES.length],
        tone,
        source: "plano" as const,
      })),
    );
  }
  refresh();
  const how = gen.source === "ia" ? "pela IA" : "com o modelo pronto";
  const next = status === "agendado" ? "Já está agendado (modo automático)." : "Revise e aprove.";
  return {
    ok: true,
    message: `Planejamento de 30 dias criado ${how}: ${slots.length} conteúdos. ${next}${gen.warning ? ` (${gen.warning})` : ""}`,
  };
}

export async function approvePlanAction(): Promise<ActionResult> {
  const user = await requireUser();
  const drafts = await db
    .select({ id: posts.id, format: posts.format })
    .from(posts)
    .where(and(eq(posts.userId, user.id), eq(posts.status, "rascunho"), gte(posts.scheduledAt, new Date())));
  if (!drafts.length) return { ok: false, message: "Não há conteúdos aguardando aprovação." };
  await db.update(posts).set({ status: "agendado", error: null }).where(inArray(posts.id, drafts.map((d) => d.id)));
  refresh();
  const vids = drafts.filter((d) => d.format === "video").length;
  const usage = await videoUsage(user);
  const warn = vids > usage.remaining ? ` Atenção: ${vids} vídeos no plano e ${usage.remaining} créditos restantes neste ciclo.` : "";
  return { ok: true, message: `Plano aprovado. ${drafts.length} conteúdos enviados para o calendário.${warn}` };
}

export async function removePostAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const res = await db
    .delete(posts)
    .where(and(eq(posts.id, id), eq(posts.userId, user.id), ne(posts.status, "publicado")))
    .returning({ id: posts.id });
  refresh();
  return res.length ? { ok: true, message: "Removido do calendário." } : { ok: false, message: "Não foi possível remover." };
}

export async function approvePostAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const [p] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.userId, user.id))).limit(1);
  if (!p) return { ok: false, message: "Conteúdo não encontrado." };
  const v = checkCompliance([p.caption, ...p.slides].join("\n"));
  if (v.length) return { ok: false, message: `Corrija antes de aprovar: ${v.map((x) => x.title).join("; ")}.` };
  await db.update(posts).set({ status: "agendado", error: null, attempts: 0 }).where(eq(posts.id, id));
  refresh();
  return { ok: true, message: `Aprovado para ${fmtDM(p.scheduledAt)} às ${fmtHour(p.scheduledAt)}.` };
}

export async function publishNowAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const [p] = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.userId, user.id))).limit(1);
  if (!p) return { ok: false, message: "Conteúdo não encontrado." };
  const v = checkCompliance([p.caption, ...p.slides].join("\n"));
  if (v.length) return { ok: false, message: `Bloqueado pelo filtro de conformidade: ${v.map((x) => x.title).join("; ")}.` };
  const r = await publishOne(id, user.id);
  refresh();
  if (r.status === "publicado") return { ok: true, message: `Publicado no ${CHANNEL_LABEL[p.channel]}.` };
  if (r.status === "manual") return { ok: true, message: "Publicação assistida: baixe a arte e publique pelo aplicativo da rede." };
  return { ok: false, message: r.error ?? "Não foi possível publicar agora." };
}

export async function markPublishedAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  await db
    .update(posts)
    .set({ status: "publicado", publishedAt: new Date(), error: null })
    .where(and(eq(posts.id, id), eq(posts.userId, user.id), inArray(posts.status, ["manual", "falhou"])));
  refresh();
  return { ok: true, message: "Marcado como publicado." };
}

// ------------------------------------------------------------------- criativos
export async function generateCaptionAction(input: { topic: string; tone: Tone; format: Format; channel: Channel }) {
  const user = await requireUser();
  const topic = input.topic.trim().slice(0, 140) || "Consórcio em 3 passos";
  const r = await generateCaption(
    profileOf(user),
    topic,
    TONES.includes(input.tone) ? input.tone : "Consultivo",
    IMAGE_FORMATS.includes(input.format) ? input.format : "post",
    CHANNELS.includes(input.channel) ? input.channel : "instagram",
    user.id,
  );
  return { ok: true, caption: r.value.caption, slides: r.value.slides, source: r.source, warning: r.warning ?? null };
}

export async function saveCreativeAction(input: {
  id?: string;
  topic: string;
  format: Format;
  style: ArtStyle;
  tone: Tone;
  caption: string;
  slides: string[];
  channel: Channel;
  when: string;
}): Promise<ActionResult & { id?: string }> {
  const user = await requireUser();
  if (!canOperate(user.subscriptionStatus)) return { ok: false, message: "Assinatura inativa." };
  const title = input.topic.trim().slice(0, 140);
  if (!title) return { ok: false, message: "Escolha um tema." };
  const format = IMAGE_FORMATS.includes(input.format) ? input.format : "post";
  const channel = CHANNELS.includes(input.channel) ? input.channel : "instagram";
  if (channel === "youtube") return { ok: false, message: "O YouTube Shorts aceita apenas vídeos." };
  const slides = input.slides.map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const v = checkCompliance([input.caption, ...slides].join("\n"));
  if (v.length) return { ok: false, message: `Corrija os pontos de conformidade antes de agendar: ${v.map((x) => x.title).join("; ")}.` };
  const when = fromInputValue(input.when);
  if (!when) return { ok: false, message: "Data e hora inválidas." };
  if (when.getTime() < Date.now() - 60_000) return { ok: false, message: "Escolha um horário no futuro." };
  const values = {
    title,
    format,
    channel,
    style: STYLES.includes(input.style) ? input.style : "lilas",
    tone: TONES.includes(input.tone) ? input.tone : "Consultivo",
    caption: input.caption.slice(0, 2200),
    slides: slides.length ? slides : [title],
    scheduledAt: when,
    status: "agendado" as const,
    error: null,
    attempts: 0,
  };
  let id = input.id;
  if (id) {
    const res = await db
      .update(posts)
      .set(values)
      .where(and(eq(posts.id, id), eq(posts.userId, user.id), ne(posts.status, "publicado")))
      .returning({ id: posts.id });
    if (!res.length) return { ok: false, message: "Este conteúdo já foi publicado e não pode ser alterado." };
  } else {
    const [row] = await db.insert(posts).values({ ...values, userId: user.id, source: "manual" }).returning({ id: posts.id });
    id = row.id;
  }
  refresh();
  return { ok: true, id, message: `Agendado para ${fmtDM(when)} às ${fmtHour(when)} no ${CHANNEL_LABEL[channel]}.` };
}
