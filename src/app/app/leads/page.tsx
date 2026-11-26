import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { fmtDM, localParts, startOfMonth } from "@/lib/dates";
import { whatsappLink } from "@/lib/whatsapp";
import { Stat, Topbar } from "@/components/ui";
import { CopyField, LeadsBoard, NewLeadButton } from "@/components/LeadsBoard";

export const metadata = { title: "Leads e funil" };

const VIDEO_SOURCES = ["Reels", "TikTok", "YouTube"];

export default async function Leads() {
  const user = await requireUser();
  const { y, m } = localParts(new Date());
  const monthStart = startOfMonth(y, m);
  const rows = await db
    .select()
    .from(leads)
    .where(and(eq(leads.userId, user.id), ne(leads.stage, "perdido")))
    .orderBy(desc(leads.createdAt))
    .limit(300);
  const cnt = sql<number>`count(*)::int`;
  const [[month], [fromVideo], [meetings], [sales]] = await Promise.all([
    db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, user.id), gte(leads.createdAt, monthStart))),
    db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, user.id), gte(leads.createdAt, monthStart), inArray(leads.source, VIDEO_SOURCES))),
    db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, user.id), gte(leads.createdAt, monthStart), inArray(leads.stage, ["reuniao", "proposta", "fechado"]))),
    db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, user.id), gte(leads.updatedAt, monthStart), eq(leads.stage, "fechado"))),
  ]);

  return (
    <>
      <Topbar title="Leads e funil" subtitle="Arraste os cards para mudar a etapa" right={<NewLeadButton />} />
      <div className="g4" style={{ marginBottom: 18 }}>
        <Stat label="Leads no mês" value={month.n} />
        <Stat label="Vindos de vídeos" value={fromVideo.n} />
        <Stat label="Reuniões" value={meetings.n} />
        <Stat label="Vendas" value={sales.n} />
      </div>
      <LeadsBoard
        initial={rows.map((l) => ({
          id: l.id,
          name: l.name,
          phone: l.phone,
          interest: l.interest,
          source: l.source,
          stage: l.stage,
          notes: l.notes,
          created: fmtDM(l.createdAt),
          whatsapp: whatsappLink(l.phone, `Olá, ${l.name.split(" ")[0]}! Aqui é ${user.name.split(" ")[0]}, consultor de consórcio.`),
        }))}
      />
      <div className="card mt">
        <h3>Sua página de captação</h3>
        <p className="sub" style={{ marginBottom: 12 }}>
          Coloque o link na bio do Instagram e nos vídeos. Quem preencher entra direto na coluna “Novos” e já abre uma conversa no seu WhatsApp.
        </p>
        <div className="g2" style={{ gap: 12 }}>
          <div>
            <label className="small muted">Página “Simule seu consórcio”</label>
            <CopyField label="Página de captação" value={`${env.appUrl}/c/${user.slug}`} />
          </div>
          <div>
            <label className="small muted">Link direto do WhatsApp (conta cliques)</label>
            <CopyField label="Link do WhatsApp" value={`${env.appUrl}/w/${user.slug}`} />
          </div>
        </div>
        {!user.whatsapp ? (
          <p className="err">Cadastre seu WhatsApp em Meu perfil para os links funcionarem.</p>
        ) : null}
      </div>
    </>
  );
}
