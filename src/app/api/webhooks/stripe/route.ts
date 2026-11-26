import { env } from "@/lib/env";
import { getStripe, handleStripeEvent } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!env.stripe.secretKey || !env.stripe.webhookSecret) {
    return Response.json({ error: "Stripe não configurado" }, { status: 501 });
  }
  const signature = req.headers.get("stripe-signature");
  const body = await req.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature ?? "", env.stripe.webhookSecret);
  } catch {
    return Response.json({ error: "assinatura inválida" }, { status: 400 });
  }
  try {
    await handleStripeEvent(event);
  } catch (e) {
    console.error("[stripe] webhook", e);
    return Response.json({ error: "falha ao processar" }, { status: 500 });
  }
  return Response.json({ received: true });
}
