"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, type Specialty } from "@/lib/db/schema";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { SPECIALTIES } from "@/lib/content";
import type { ActionResult } from "./content";

const s = (v: unknown, n = 120) => String(v ?? "").trim().slice(0, n);

export async function updateProfileAction(input: {
  name: string;
  city: string;
  uf: string;
  whatsapp: string;
  igHandle: string;
  specialty: Specialty;
}): Promise<ActionResult> {
  const user = await requireUser();
  const name = s(input.name);
  if (!name) return { ok: false, message: "O nome não pode ficar vazio." };
  const handle = s(input.igHandle, 60).replace(/^@?/, "");
  await db
    .update(users)
    .set({
      name,
      city: s(input.city, 60),
      uf: s(input.uf, 2).toUpperCase(),
      whatsapp: s(input.whatsapp, 30),
      igHandle: handle ? `@${handle}` : "",
      specialty: SPECIALTIES.includes(input.specialty) ? input.specialty : user.specialty,
    })
    .where(eq(users.id, user.id));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Perfil salvo." };
}

export async function consentAvatarAction(): Promise<ActionResult> {
  const user = await requireUser();
  await db.update(users).set({ avatarConsentAt: new Date() }).where(eq(users.id, user.id));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Consentimento registrado. O administrador vai vincular o seu avatar." };
}

export async function revokeAvatarAction(): Promise<ActionResult> {
  const user = await requireUser();
  await db.update(users).set({ avatarConsentAt: null }).where(eq(users.id, user.id));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Consentimento revogado. Nenhum vídeo novo será gerado com o seu avatar." };
}

export async function changePasswordAction(input: { current: string; next: string }): Promise<ActionResult> {
  const user = await requireUser();
  if (input.next.length < 8) return { ok: false, message: "A nova senha precisa ter pelo menos 8 caracteres." };
  if (!user.passwordHash || !(await verifyPassword(input.current, user.passwordHash))) {
    return { ok: false, message: "A senha atual não confere." };
  }
  await db.update(users).set({ passwordHash: await hashPassword(input.next) }).where(eq(users.id, user.id));
  return { ok: true, message: "Senha alterada." };
}
