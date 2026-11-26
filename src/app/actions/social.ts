"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialAccounts, users, type Channel, type PublishMode } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { CHANNEL_LABEL } from "@/lib/content";
import { channelAvailable, saveAccount } from "@/lib/social";
import type { ActionResult } from "./content";

const CHANNELS: Channel[] = ["instagram", "facebook", "tiktok", "youtube"];
const MODES: PublishMode[] = ["auto", "aprov", "assist"];

export async function connectDemoAction(channel: Channel): Promise<ActionResult> {
  const user = await requireUser();
  if (!CHANNELS.includes(channel) || channelAvailable(channel) !== "demo") {
    return { ok: false, message: "Conexão simulada disponível só no modo demonstração." };
  }
  const name =
    channel === "instagram"
      ? user.igHandle || `@${user.slug.split("-").slice(0, -1).join("")}`
      : channel === "facebook"
        ? `${user.name} Consórcios`
        : `${user.name} (demonstração)`;
  await saveAccount(user.id, channel, { externalId: "demo", name, accessToken: "demo", meta: { demo: true } });
  revalidatePath("/app/redes");
  return { ok: true, message: `${CHANNEL_LABEL[channel]} conectado (simulação).` };
}

export async function disconnectAction(channel: Channel): Promise<ActionResult> {
  const user = await requireUser();
  await db.delete(socialAccounts).where(and(eq(socialAccounts.userId, user.id), eq(socialAccounts.provider, channel)));
  revalidatePath("/app/redes");
  return { ok: true, message: `${CHANNEL_LABEL[channel]} desconectado.` };
}

export async function setPublishModeAction(mode: PublishMode): Promise<ActionResult> {
  const user = await requireUser();
  if (!MODES.includes(mode)) return { ok: false, message: "Modo inválido." };
  await db.update(users).set({ publishMode: mode }).where(eq(users.id, user.id));
  revalidatePath("/app", "layout");
  return { ok: true, message: "Modo de publicação atualizado." };
}
