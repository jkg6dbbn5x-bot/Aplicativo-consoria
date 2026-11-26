"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clicks, leads, users, type LeadStage } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { whatsappLink } from "@/lib/whatsapp";
import type { ActionResult } from "./content";

const STAGES: LeadStage[] = ["novo", "contato", "reuniao", "proposta", "fechado", "perdido"];
const SOURCES = ["Instagram", "Reels", "TikTok", "Facebook", "YouTube", "WhatsApp", "Indicação", "Página de captação"];
const clean = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);

export async function createLeadAction(input: { name: string; phone: string; interest: string; source: string }): Promise<ActionResult> {
  const user = await requireUser();
  const name = clean(input.name);
  if (!name) return { ok: false, message: "Informe o nome do lead." };
  await db.insert(leads).values({
    userId: user.id,
    name,
    phone: clean(input.phone, 30),
    interest: clean(input.interest) || "A definir",
    source: SOURCES.includes(input.source) ? input.source : "Instagram",
  });
  revalidatePath("/app", "layout");
  return { ok: true, message: "Lead adicionado." };
}

export async function moveLeadAction(id: string, stage: LeadStage): Promise<ActionResult> {
  const user = await requireUser();
  if (!STAGES.includes(stage)) return { ok: false, message: "Etapa inválida." };
  await db.update(leads).set({ stage, updatedAt: new Date() }).where(and(eq(leads.id, id), eq(leads.userId, user.id)));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Etapa atualizada." };
}

export async function updateLeadAction(id: string, input: { name: string; phone: string; interest: string; notes: string }): Promise<ActionResult> {
  const user = await requireUser();
  const name = clean(input.name);
  if (!name) return { ok: false, message: "O nome não pode ficar vazio." };
  await db
    .update(leads)
    .set({ name, phone: clean(input.phone, 30), interest: clean(input.interest), notes: clean(input.notes, 2000), updatedAt: new Date() })
    .where(and(eq(leads.id, id), eq(leads.userId, user.id)));
  revalidatePath("/app/leads");
  return { ok: true, message: "Lead salvo." };
}

export async function deleteLeadAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  await db.delete(leads).where(and(eq(leads.id, id), eq(leads.userId, user.id)));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Lead excluído." };
}

/** Formulário da página pública do consultor: cria o lead e abre o WhatsApp. */
export async function publicLeadAction(slug: string, fd: FormData) {
  if (clean(fd.get("site"))) redirect(`/c/${slug}?enviado=1`); // campo-isca contra robôs
  const [u] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
  if (!u || !u.active) redirect("/");
  const name = clean(fd.get("name"));
  const phone = clean(fd.get("phone"), 30);
  const goal = clean(fd.get("goal"), 40);
  const value = clean(fd.get("value"), 40);
  const origin = clean(fd.get("origin"), 30) || "Página de captação";
  if (!name || phone.replace(/\D/g, "").length < 10) redirect(`/c/${slug}?erro=1`);
  await db.insert(leads).values({
    userId: u.id,
    name,
    phone,
    interest: [goal, value].filter(Boolean).join(" · ") || "A definir",
    source: origin,
  });
  await db.insert(clicks).values({ userId: u.id, source: origin.toLowerCase() });
  const text = `Olá, ${u.name.split(" ")[0]}! Sou ${name} e quero simular um consórcio${goal ? ` de ${goal.toLowerCase()}` : ""}${value ? ` (${value})` : ""}.`;
  const link = whatsappLink(u.whatsapp, text);
  redirect(link ?? `/c/${slug}?enviado=1`);
}
