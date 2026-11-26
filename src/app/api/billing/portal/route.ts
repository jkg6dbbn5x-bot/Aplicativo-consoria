import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { portalUrl } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${env.appUrl}/login`);
  try {
    return NextResponse.redirect(await portalUrl(user), 303);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Não foi possível abrir o portal.";
    return NextResponse.redirect(`${env.appUrl}/app/perfil?erro=${encodeURIComponent(msg)}#assinatura`, 303);
  }
}
