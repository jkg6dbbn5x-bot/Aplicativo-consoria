import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clicks, users } from "@/lib/db/schema";
import { env } from "@/lib/env";
import { whatsappLink } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

// Link curto do WhatsApp: conta o clique (para os relatórios) e abre a conversa.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [u] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
  if (!u || !u.active) return NextResponse.redirect(env.appUrl);
  const source = (new URL(req.url).searchParams.get("o") ?? "direto").toLowerCase().slice(0, 30);
  await db.insert(clicks).values({ userId: u.id, source });
  const link = whatsappLink(u.whatsapp, `Olá, ${u.name.split(" ")[0]}! Vi seu conteúdo e quero simular um consórcio.`);
  return NextResponse.redirect(link ?? `${env.appUrl}/c/${u.slug}`);
}
