import "server-only";
import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, type PlanId, type SubStatus, type User } from "@/lib/db/schema";
import { env } from "@/lib/env";

// Cobrança recorrente com Stripe Checkout + Portal do cliente.
// O webhook (/api/webhooks/stripe) mantém plano, status e ciclo de créditos em dia.

let stripe: Stripe | null = null;
export function getStripe(): Stripe {
  if (!env.stripe.secretKey) throw new Error("STRIPE_SECRET_KEY não configurada");
  return (stripe ??= new Stripe(env.stripe.secretKey));
}

export function planFromPrice(priceId: string | undefined | null): PlanId | null {
  if (!priceId) return null;
  const entry = Object.entries(env.stripe.prices).find(([, id]) => id === priceId);
  return (entry?.[0] as PlanId) ?? null;
}

export async function checkoutUrl(user: User, plan: PlanId): Promise<string> {
  const price = env.stripe.prices[plan];
  if (!price) throw new Error(`Preço do plano ${plan} não configurado (STRIPE_PRICE_${plan.toUpperCase()})`);
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price, quantity: 1 }],
    customer: user.stripeCustomerId ?? undefined,
    customer_email: user.stripeCustomerId ? undefined : user.email,
    client_reference_id: user.id,
    metadata: { userId: user.id, plan },
    subscription_data: { metadata: { userId: user.id, plan } },
    allow_promotion_codes: true,
    locale: "pt-BR",
    success_url: `${env.appUrl}/app/perfil?assinatura=ok`,
    cancel_url: `${env.appUrl}/app/perfil?assinatura=cancelada`,
  });
  if (!session.url) throw new Error("O Stripe não devolveu o link de pagamento");
  return session.url;
}

export async function portalUrl(user: User): Promise<string> {
  if (!user.stripeCustomerId) throw new Error("Este consultor ainda não tem cadastro de pagamento");
  const session = await getStripe().billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${env.appUrl}/app/perfil`,
  });
  return session.url;
}

function mapStatus(s: string): SubStatus {
  if (s === "active" || s === "trialing") return "ativo";
  if (s === "past_due" || s === "unpaid" || s === "incomplete") return "inadimplente";
  return "cancelado";
}

const toDate = (n: unknown) => (typeof n === "number" && n > 0 ? new Date(n * 1000) : null);

async function applySubscription(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const item = sub.items.data[0] as (Stripe.SubscriptionItem & { current_period_start?: number; current_period_end?: number }) | undefined;
  const legacy = sub as unknown as { current_period_start?: number; current_period_end?: number };
  const plan = planFromPrice(item?.price?.id) ?? ((sub.metadata?.plan as PlanId | undefined) ?? null);
  const userId = sub.metadata?.userId;

  const [byId] = userId ? await db.select().from(users).where(eq(users.id, userId)).limit(1) : [];
  const [byCustomer] = byId ? [byId] : await db.select().from(users).where(eq(users.stripeCustomerId, customerId)).limit(1);
  const user = byCustomer;
  if (!user) {
    console.warn("[stripe] assinatura sem consultor correspondente", sub.id);
    return;
  }
  await db
    .update(users)
    .set({
      stripeCustomerId: customerId,
      stripeSubscriptionId: sub.id,
      subscriptionStatus: mapStatus(sub.status),
      ...(plan ? { plan } : {}),
      periodStart: toDate(item?.current_period_start ?? legacy.current_period_start),
      periodEnd: toDate(item?.current_period_end ?? legacy.current_period_end),
    })
    .where(eq(users.id, user.id));
}

export async function handleStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      const userId = s.client_reference_id ?? s.metadata?.userId;
      const customerId = typeof s.customer === "string" ? s.customer : s.customer?.id;
      if (userId && customerId) await db.update(users).set({ stripeCustomerId: customerId }).where(eq(users.id, userId));
      const subId = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
      if (subId) await applySubscription(await getStripe().subscriptions.retrieve(subId));
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await applySubscription(event.data.object as Stripe.Subscription);
      break;
    default:
      break;
  }
}
