"use server";

import { redirect } from "next/navigation";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, type Specialty } from "@/lib/db/schema";
import { createSession, destroySession, hashPassword, slugify, verifyPassword } from "@/lib/auth";
import { SPECIALTIES } from "@/lib/content";

export type FormState = { error?: string; ok?: string } | undefined;

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = field(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Preencha e-mail e senha." };
  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = u?.passwordHash ? await verifyPassword(password, u.passwordHash) : false;
  if (!u || !ok || !u.active) return { error: "E-mail ou senha incorretos." };
  await createSession(u.id);
  redirect("/app");
}

export async function setupAction(_: FormState, fd: FormData): Promise<FormState> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  if (n > 0) return { error: "O app já foi configurado. Entre com sua conta." };
  const name = field(fd, "name");
  const email = field(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name || !email.includes("@")) return { error: "Informe nome e um e-mail válido." };
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  const specialty = (SPECIALTIES.includes(field(fd, "specialty") as Specialty) ? field(fd, "specialty") : "Imóveis") as Specialty;
  const [u] = await db
    .insert(users)
    .values({
      name,
      email,
      passwordHash: await hashPassword(password),
      role: "admin",
      city: field(fd, "city"),
      uf: field(fd, "uf").toUpperCase().slice(0, 2),
      whatsapp: field(fd, "whatsapp"),
      specialty,
      plan: "premium",
      subscriptionStatus: "ativo",
      slug: slugify(name),
    })
    .returning({ id: users.id });
  await createSession(u.id);
  redirect("/app");
}

export async function acceptInviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = field(fd, "token");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  if (password !== confirm) return { error: "As senhas não conferem." };
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.inviteToken, token), gt(users.inviteExpiresAt, new Date())))
    .limit(1);
  if (!u) return { error: "Convite inválido ou expirado. Peça um novo link ao administrador." };
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), inviteToken: null, inviteExpiresAt: null })
    .where(eq(users.id, u.id));
  await createSession(u.id);
  redirect("/app/perfil?bemvindo=1");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
