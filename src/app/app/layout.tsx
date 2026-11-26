import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { initials } from "@/lib/content";
import { MobileNav, Sidebar } from "@/components/Nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(leads)
    .where(and(eq(leads.userId, user.id), eq(leads.stage, "novo")));
  const place = user.role === "admin" ? "Administrador" : `Consultor${user.city ? ` · ${user.city}${user.uf ? `/${user.uf}` : ""}` : ""}`;
  return (
    <div id="app">
      <Sidebar name={user.name} place={place} initials={initials(user.name)} isAdmin={user.role === "admin"} newLeads={n} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <MobileNav isAdmin={user.role === "admin"} newLeads={n} />
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
