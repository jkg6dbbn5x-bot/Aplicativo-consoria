import Link from "next/link";
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { clicks, leads, posts } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { CHANNEL_LABEL, FORMAT_LABEL } from "@/lib/content";
import { PLANS } from "@/lib/plans";
import { BarRow, Empty, Stat, Topbar, pctDelta } from "@/components/ui";

export const metadata = { title: "Relatórios" };

const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : String(n));

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const user = await requireUser();
  const { p } = await searchParams;
  const days = p === "90" ? 90 : 30;
  const now = Date.now();
  const since = new Date(now - days * 86400_000);
  const before = new Date(now - 2 * days * 86400_000);
  const uid = user.id;

  const reachIn = (from: Date, to: Date) =>
    db
      .select({ n: sql<number>`coalesce(sum(${posts.reach}),0)::int` })
      .from(posts)
      .where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, from), lt(posts.publishedAt, to)));
  const countIn = (table: typeof clicks | typeof leads, from: Date, to: Date) =>
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(table)
      .where(and(eq(table.userId, uid), gte(table.createdAt, from), lt(table.createdAt, to)));

  const nowD = new Date(now);
  const [[reach], [reachPrev], [clk], [clkPrev], [lds], [ldsPrev], [likes], byFormat, bySource, top] = await Promise.all([
    reachIn(since, nowD),
    reachIn(before, since),
    countIn(clicks, since, nowD),
    countIn(clicks, before, since),
    countIn(leads, since, nowD),
    countIn(leads, before, since),
    db
      .select({ n: sql<number>`coalesce(sum(${posts.likes} + ${posts.comments}),0)::int` })
      .from(posts)
      .where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, since))),
    db
      .select({ format: posts.format, reach: sql<number>`coalesce(sum(${posts.reach}),0)::int` })
      .from(posts)
      .where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, since)))
      .groupBy(posts.format),
    db
      .select({ source: leads.source, n: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(eq(leads.userId, uid), gte(leads.createdAt, since)))
      .groupBy(leads.source)
      .orderBy(desc(sql`count(*)`)),
    db
      .select()
      .from(posts)
      .where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, since)))
      .orderBy(desc(posts.reach))
      .limit(5),
  ]);

  const leadsByPost = top.length
    ? await db
        .select({ postId: leads.postId, n: sql<number>`count(*)::int` })
        .from(leads)
        .where(and(eq(leads.userId, uid), gte(leads.createdAt, since)))
        .groupBy(leads.postId)
    : [];
  const monthlyBRL = PLANS[user.plan].priceBRL * (days / 30);
  const cpl = lds.n ? monthlyBRL / lds.n : 0;
  const cplPrev = ldsPrev.n ? monthlyBRL / ldsPrev.n : 0;
  const formats = (["video", "carrossel", "post", "stories"] as const).map((f) => ({
    label: f === "video" ? "Vídeo avatar" : FORMAT_LABEL[f],
    v: byFormat.find((x) => x.format === f)?.reach ?? 0,
  }));
  const maxF = Math.max(1, ...formats.map((f) => f.v));
  const maxS = Math.max(1, ...bySource.map((s) => s.n));

  return (
    <>
      <Topbar
        title="Relatórios"
        subtitle={`Desempenho dos últimos ${days} dias`}
        right={
          <div className="seg">
            <Link href="/app/relatorios" className={days === 30 ? "on" : ""} style={segStyle(days === 30)}>
              30 dias
            </Link>
            <Link href="/app/relatorios?p=90" className={days === 90 ? "on" : ""} style={segStyle(days === 90)}>
              90 dias
            </Link>
          </div>
        }
      />
      <div className="g4">
        <Stat label="Alcance total" value={fmtK(reach.n)} delta={pctDelta(reach.n, reachPrev.n)} small />
        <Stat label="Interações" value={fmtK(likes.n)} small />
        <Stat label="Cliques no WhatsApp" value={clk.n} delta={pctDelta(clk.n, clkPrev.n)} small />
        <Stat
          label="Custo por lead"
          value={cpl ? `R$ ${cpl.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
          delta={cpl && cplPrev ? pctDelta(cpl, cplPrev) : ""}
          small
        />
      </div>
      <div className="g2 mt">
        <div className="card">
          <h3>Alcance por formato</h3>
          <p className="sub">Pessoas alcançadas</p>
          {maxF > 1 ? (
            <div className="chart" style={{ height: 200 }}>
              {formats.map((f) => (
                <div className="c" key={f.label}>
                  <i style={{ height: `${(f.v / maxF) * 100}%` }} title={f.v.toLocaleString("pt-BR")} />
                  <small>{f.label}</small>
                </div>
              ))}
            </div>
          ) : (
            <Empty>Ainda sem métricas. Elas chegam das contas conectadas algumas horas depois de cada publicação.</Empty>
          )}
        </div>
        <div className="card">
          <h3>Leads por canal</h3>
          <p className="sub" style={{ marginBottom: 8 }}>
            De onde vêm os contatos
          </p>
          {bySource.length ? (
            bySource.map((s) => <BarRow key={s.source} label={s.source} value={s.n} max={maxS} display={String(s.n)} cols="140px 1fr 40px" />)
          ) : (
            <Empty>Nenhum lead no período.</Empty>
          )}
        </div>
      </div>
      <div className="card mt">
        <h3 style={{ marginBottom: 8 }}>Melhores conteúdos</h3>
        {top.length ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Conteúdo</th>
                  <th>Formato</th>
                  <th>Canal</th>
                  <th>Alcance</th>
                  <th>Leads</th>
                </tr>
              </thead>
              <tbody>
                {top.map((t) => (
                  <tr key={t.id}>
                    <td>{t.title}</td>
                    <td>{FORMAT_LABEL[t.format]}</td>
                    <td>{CHANNEL_LABEL[t.channel]}</td>
                    <td>{fmtK(t.reach)}</td>
                    <td>{leadsByPost.find((l) => l.postId === t.id)?.n ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sub">Nenhuma publicação no período.</p>
        )}
        <p className="note">Custo por lead = valor da assinatura no período ÷ leads recebidos.</p>
      </div>
    </>
  );
}

function segStyle(on: boolean): React.CSSProperties {
  return {
    padding: "7px 13px",
    borderRadius: 999,
    border: `1px solid ${on ? "var(--p2)" : "var(--line)"}`,
    fontSize: 13,
    background: on ? "var(--lav)" : "#fff",
    color: on ? "var(--p3)" : "var(--ink2)",
    fontWeight: on ? 600 : 400,
  };
}
