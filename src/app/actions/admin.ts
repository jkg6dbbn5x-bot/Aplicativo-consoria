"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, type PlanId, type Role, type Specialty, type SubStatus } from "@/lib/db/schema";
import { requireAdmin, slugify } from "@/lib/auth";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";
import { inviteEmail, sendEmail } from "@/lib/email";
import { PLAN_IDS } from "@/lib/plans";
import { SPECIALTIES } from "@/lib/content";
import { removeDemo, seedDemo } from "@/lib/demo";
import { runTick } from "@/lib/jobs";
import type { ActionResult } from "./content";

const STATUSES: SubStatus[] = ["teste", "ativo", "inadimplente", "cancelado"];
const s = (v: unknown, n = 120) => String(v ?? "").trim().slice(0, n);
const inviteLink = (token: string) => `${env.appUrl}/convite/${token}`;
const WEEK = 7 * 86400_000;

export async function inviteConsultantAction(input: {
  name: string;
  email: string;
  city: string;
  uf: string;
  whatsapp: string;
  plan: PlanId;
  specialty: Specialty;
}): Promise<ActionResult & { link?: string }> {
  await requireAdmin();
  const name = s(input.name);
  const email = s(input.email).toLowerCase();
  if (!name || !email.includes("@")) return { ok: false, message: "Informe nome e e-mail válidos." };
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (exists) return { ok: false, message: "Já existe um consultor com este e-mail." };
  const token = randomToken();
  await db.insert(users).values({
    name,
    email,
    city: s(input.city, 60),
    uf: s(input.uf, 2).toUpperCase(),
    whatsapp: s(input.whatsapp, 30),
    plan: PLAN_IDS.includes(input.plan) ? input.plan : "profissional",
    specialty: SPECIALTIES.includes(input.specialty) ? input.specialty : "Imóveis",
    subscriptionStatus: "teste",
    slug: slugify(name),
    inviteToken: token,
    inviteExpiresAt: new Date(Date.now() + WEEK),
  });
  const link = inviteLink(token);
  const sent = await sendEmail(email, "Seu acesso à ConsorIA", inviteEmail(name, link));
  revalidatePath("/app/admin");
  return { ok: true, link, message: sent ? `Convite enviado para ${email}.` : "Consultor criado. Copie o link de convite e envie para ele." };
}

export async function updateConsultantAction(
  id: string,
  input: { plan: PlanId; status: SubStatus; role: Role; active: boolean; avatarId: string; voiceId: string },
): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (id === admin.id && (input.role !== "admin" || !input.active)) {
    return { ok: false, message: "Você não pode remover o seu próprio acesso de administrador." };
  }
  await db
    .update(users)
    .set({
      plan: PLAN_IDS.includes(input.plan) ? input.plan : undefined,
      subscriptionStatus: STATUSES.includes(input.status) ? input.status : undefined,
      role: input.role === "admin" ? "admin" : "consultor",
      active: !!input.active,
      heygenAvatarId: s(input.avatarId) || null,
      heygenVoiceId: s(input.voiceId) || null,
    })
    .where(eq(users.id, id));
  revalidatePath("/app/admin");
  return { ok: true, message: "Consultor atualizado." };
}

export async function newInviteLinkAction(id: string): Promise<ActionResult & { link?: string }> {
  await requireAdmin();
  const token = randomToken();
  const [u] = await db
    .update(users)
    .set({ inviteToken: token, inviteExpiresAt: new Date(Date.now() + WEEK) })
    .where(eq(users.id, id))
    .returning({ email: users.email, name: users.name });
  if (!u) return { ok: false, message: "Consultor não encontrado." };
  const link = inviteLink(token);
  const sent = await sendEmail(u.email, "Seu link de acesso à ConsorIA", inviteEmail(u.name, link));
  return { ok: true, link, message: sent ? `Novo link enviado para ${u.email}.` : "Novo link gerado. Copie e envie ao consultor." };
}

export async function seedDemoAction(): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!env.demoMode) return { ok: false, message: "Dados de demonstração só no modo demonstração (DEMO_MODE=true)." };
  await seedDemo(admin);
  revalidatePath("/app", "layout");
  return { ok: true, message: "Dados de demonstração carregados." };
}

export async function removeDemoAction(): Promise<ActionResult> {
  await requireAdmin();
  await removeDemo();
  revalidatePath("/app", "layout");
  return { ok: true, message: "Dados de demonstração removidos." };
}

export async function runTickAction(): Promise<ActionResult> {
  await requireAdmin();
  const r = await runTick();
  revalidatePath("/app", "layout");
  return {
    ok: r.erros.length === 0,
    message: `Agendador rodou: ${r.publicados} publicados, ${r.falhas} falhas, ${r.videosIniciados} vídeos iniciados, ${r.videosProntos} prontos.${r.erros.length ? ` Erros: ${r.erros.join("; ")}` : ""}`,
  };
}
