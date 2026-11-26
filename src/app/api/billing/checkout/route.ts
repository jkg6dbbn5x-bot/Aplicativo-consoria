import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { env, integrations } from "@/lib/env";
import { checkoutUrl, portalUrl } from "@/lib/billing";
import { PLAN_IDS } from "@/lib/plans";
import type { PlanId } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${env.appUrl}/login`);
  const plan = new URL(req.url).searchParams.get("plan") as PlanId;
  const back = (msg: string) => NextResponse.redirect(`${env.appUrl}/app/perfil?erro=${encodeURIComponent(msg)}#assinatura`, 303);
  if (!integrations().stripe) return back("Cobrança ainda não configurada.");
  if (!PLAN_IDS.includes(plan)) return back("Plano inválido.");
  try {
    // Quem já assina troca de plano pelo portal do Stripe (evita duas assinaturas).
    const url = user.stripeSubscriptionId ? await portalUrl(user) : await checkoutUrl(user, plan);
    return NextResponse.redirect(url, 303);
  } catch (e) {
    console.error("[billing] checkout", e);
    return back(e instanceof Error ? e.message : "Não foi possível abrir o pagamento.");
  }
}
