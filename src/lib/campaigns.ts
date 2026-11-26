import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { campaigns, posts, users, type Campaign, type User } from "@/lib/db/schema";
import { checkCompliance } from "@/lib/compliance";
import { personalize, templateSlides } from "@/lib/content";
import { addDays, today, zonedTime } from "@/lib/dates";
import { PLANS, canOperate } from "@/lib/plans";
import { profileOf } from "@/lib/video";

/** Consultores que podem receber a campanha (plano com biblioteca, assinatura em dia, mesma linha). */
export function eligible(c: Campaign, u: User): boolean {
  return u.active && PLANS[u.plan].campaigns && canOperate(u.subscriptionStatus) && (c.specialty === "Todas" || c.specialty === u.specialty);
}

/** Cria a versão personalizada da campanha para cada consultor (como rascunho para aprovação). */
export async function distribute(c: Campaign, targets: User[]): Promise<{ consultants: number; posts: number; blocked: number }> {
  const already = targets.length
    ? await db
        .selectDistinct({ userId: posts.userId })
        .from(posts)
        .where(and(eq(posts.campaignId, c.id), inArray(posts.userId, targets.map((t) => t.id))))
    : [];
  const done = new Set(already.map((a) => a.userId));
  const t = today();
  let consultants = 0;
  let created = 0;
  let blocked = 0;
  for (const u of targets) {
    if (done.has(u.id) || !eligible(c, u)) continue;
    const p = profileOf(u);
    const rows = [];
    for (const it of c.items) {
      const title = personalize(it.topic, p);
      const caption = personalize(it.caption, p);
      const slides = it.format === "video" ? [] : it.format === "carrossel" ? [title, ...templateSlides(title, p).slice(1)] : [title];
      if (checkCompliance([caption, ...slides].join("\n")).length) {
        blocked++;
        continue;
      }
      const d = addDays(t, Math.max(1, it.day));
      rows.push({
        userId: u.id,
        title,
        format: it.format,
        channel: "instagram" as const,
        scheduledAt: zonedTime(d.y, d.m, d.d, it.format === "video" ? 19 : 12),
        status: u.publishMode === "auto" ? ("agendado" as const) : ("rascunho" as const),
        caption,
        slides,
        source: "campanha" as const,
        campaignId: c.id,
      });
    }
    if (rows.length) {
      await db.insert(posts).values(rows);
      consultants++;
      created += rows.length;
    }
  }
  if (consultants) {
    await db
      .update(campaigns)
      .set({ distributedAt: new Date(), distributedCount: c.distributedCount + consultants })
      .where(eq(campaigns.id, c.id));
  }
  return { consultants, posts: created, blocked };
}

export async function allEligible(c: Campaign): Promise<User[]> {
  const all = await db.select().from(users).where(eq(users.active, true));
  return all.filter((u) => eligible(c, u));
}
