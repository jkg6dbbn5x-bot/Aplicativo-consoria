"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { campaigns, type CampaignItem, type Format } from "@/lib/db/schema";
import { requireAdmin, requireUser } from "@/lib/auth";
import { allEligible, distribute, eligible } from "@/lib/campaigns";
import { checkCompliance } from "@/lib/compliance";
import { SPECIALTIES } from "@/lib/content";
import type { ActionResult } from "./content";

const FORMATS: Format[] = ["carrossel", "post", "stories", "video"];
const s = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);

export async function saveCampaignAction(input: {
  id?: string;
  title: string;
  description: string;
  headline: string;
  specialty: string;
  items: CampaignItem[];
}): Promise<ActionResult & { id?: string }> {
  const admin = await requireAdmin();
  const title = s(input.title, 120);
  if (!title) return { ok: false, message: "Dê um nome à campanha." };
  const items = input.items
    .map((it) => ({ format: FORMATS.includes(it.format) ? it.format : "post", topic: s(it.topic, 140), caption: s(it.caption, 2200), day: Math.min(60, Math.max(1, Math.round(Number(it.day) || 1))) }))
    .filter((it) => it.topic);
  if (!items.length) return { ok: false, message: "Inclua pelo menos um conteúdo com tema." };
  const v = checkCompliance(items.map((it) => `${it.topic}\n${it.caption}`).join("\n") + `\n${input.headline}`);
  if (v.length) return { ok: false, message: `Bloqueado pelo filtro de conformidade: ${v.map((x) => x.title).join("; ")}.` };
  const specialty = SPECIALTIES.includes(input.specialty as never) ? input.specialty : "Todas";
  const values = { title, description: s(input.description), headline: s(input.headline, 140), specialty, items };
  let id = input.id;
  if (id) await db.update(campaigns).set(values).where(eq(campaigns.id, id));
  else id = (await db.insert(campaigns).values({ ...values, createdBy: admin.id }).returning({ id: campaigns.id }))[0].id;
  revalidatePath("/app/campanhas");
  return { ok: true, id, message: "Campanha salva." };
}

export async function toggleApproveCampaignAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c) return { ok: false, message: "Campanha não encontrada." };
  await db.update(campaigns).set({ approved: !c.approved }).where(eq(campaigns.id, id));
  revalidatePath("/app/campanhas");
  return { ok: true, message: c.approved ? "Campanha voltou para rascunho." : "Campanha aprovada." };
}

export async function deleteCampaignAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  await db.delete(campaigns).where(eq(campaigns.id, id));
  revalidatePath("/app/campanhas");
  return { ok: true, message: "Campanha excluída." };
}

export async function distributeCampaignAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c) return { ok: false, message: "Campanha não encontrada." };
  if (!c.approved) return { ok: false, message: "Aprove a campanha antes de distribuir." };
  const r = await distribute(c, await allEligible(c));
  revalidatePath("/app", "layout");
  if (!r.consultants) return { ok: true, message: "Todos os consultores elegíveis já receberam esta campanha." };
  return {
    ok: true,
    message: `${r.consultants} versões personalizadas criadas (${r.posts} conteúdos) e enviadas para aprovação dos consultores.${r.blocked ? ` ${r.blocked} bloqueados pelo filtro.` : ""}`,
  };
}

export async function adoptCampaignAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const [c] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  if (!c || !c.approved) return { ok: false, message: "Campanha indisponível." };
  if (!eligible(c, user)) return { ok: false, message: "Esta campanha não está disponível no seu plano ou na sua especialidade." };
  const r = await distribute(c, [user]);
  revalidatePath("/app", "layout");
  return r.posts
    ? { ok: true, message: `${r.posts} conteúdos da campanha foram para o seu calendário para aprovação.` }
    : { ok: true, message: "Você já recebeu esta campanha." };
}
