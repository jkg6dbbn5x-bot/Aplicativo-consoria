import Link from "next/link";
import { and, asc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, posts, videos } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { addMonths, fmtDM, fmtHeader, greeting, localParts, startOfMonth, WEEKDAYS_SHORT } from "@/lib/dates";
import { CHANNEL_LABEL, FORMAT_LABEL } from "@/lib/content";
import { PLANS } from "@/lib/plans";
import { videoUsage } from "@/lib/video";
import { Empty, Stat, Topbar, delta, pad2 } from "@/components/ui";

export const metadata = { title: "Início" };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const MODE_LABEL = { auto: "modo automático", aprov: "modo aprovação", assist: "publicação assistida" } as const;

export default async function Inicio() {
  const user = await requireUser();
  const now = new Date();
  const { y, m } = localParts(now);
  const prevM = addMonths(y, m, -1);
  const nextM = addMonths(y, m, 1);
  const monthStart = startOfMonth(y, m);
  const prevStart = startOfMonth(prevM.y, prevM.m);
  const nextStart = startOfMonth(nextM.y, nextM.m);
  const uid = user.id;

  const count = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const cnt = sql<number>`count(*)::int`;

  const [prox, pending, failed, postsThis, postsPrev, vidsThis, vidsPrev, pubThis, onTime, leadsThis, leadsPrev, usage, weekly] =
    await Promise.all([
      db
        .select()
        .from(posts)
        .where(and(eq(posts.userId, uid), gte(posts.scheduledAt, now), inArray(posts.status, ["agendado", "rascunho"])))
        .orderBy(asc(posts.scheduledAt))
        .limit(5),
      count(db.select({ n: cnt }).from(posts).where(and(eq(posts.userId, uid), eq(posts.status, "rascunho"), gte(posts.scheduledAt, now)))),
      count(db.select({ n: cnt }).from(posts).where(and(eq(posts.userId, uid), eq(posts.status, "falhou"), gte(posts.scheduledAt, new Date(now.getTime() - 14 * 86400_000))))),
      count(db.select({ n: cnt }).from(posts).where(and(eq(posts.userId, uid), gte(posts.scheduledAt, monthStart), lt(posts.scheduledAt, nextStart)))),
      count(db.select({ n: cnt }).from(posts).where(and(eq(posts.userId, uid), gte(posts.scheduledAt, prevStart), lt(posts.scheduledAt, monthStart)))),
      count(db.select({ n: cnt }).from(videos).where(and(eq(videos.userId, uid), gte(videos.createdAt, monthStart), ne(videos.status, "falhou")))),
      count(db.select({ n: cnt }).from(videos).where(and(eq(videos.userId, uid), gte(videos.createdAt, prevStart), lt(videos.createdAt, monthStart), ne(videos.status, "falhou")))),
      count(db.select({ n: cnt }).from(posts).where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, monthStart)))),
      count(
        db
          .select({ n: cnt })
          .from(posts)
          .where(
            and(
              eq(posts.userId, uid),
              eq(posts.status, "publicado"),
              gte(posts.publishedAt, monthStart),
              sql`${posts.publishedAt} <= ${posts.scheduledAt} + interval '15 minutes'`,
            ),
          ),
      ),
      count(db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, uid), gte(leads.createdAt, monthStart)))),
      count(db.select({ n: cnt }).from(leads).where(and(eq(leads.userId, uid), gte(leads.createdAt, prevStart), lt(leads.createdAt, monthStart)))),
      videoUsage(user, now),
      db
        .select({
          week: sql<number>`floor(extract(epoch from (${now.toISOString()}::timestamptz - ${posts.publishedAt})) / 604800)::int`,
          video: sql<number>`coalesce(sum(case when ${posts.format} = 'video' then ${posts.reach} else 0 end), 0)::int`,
          art: sql<number>`coalesce(sum(case when ${posts.format} <> 'video' then ${posts.reach} else 0 end), 0)::int`,
        })
        .from(posts)
        .where(and(eq(posts.userId, uid), eq(posts.status, "publicado"), gte(posts.publishedAt, new Date(now.getTime() - 28 * 86400_000))))
        .groupBy(sql`1`),
    ]);

  const weeks = [3, 2, 1, 0].map((w, i) => {
    const row = weekly.find((r) => r.week === w);
    return { label: `S${i + 1}`, video: row?.video ?? 0, art: row?.art ?? 0 };
  });
  const maxReach = Math.max(1, ...weeks.flatMap((w) => [w.video, w.art]));
  const hasReach = weeks.some((w) => w.video || w.art);
  const plan = PLANS[user.plan];
  const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(Date.UTC(y, m - 1, 15)));
  const prevName = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(Date.UTC(prevM.y, prevM.m - 1, 15)));

  return (
    <>
      <Topbar title={`${greeting(now)}, ${user.name.split(" ")[0]}!`} subtitle={fmtHeader(now)} />
      <div className="g-2-1">
        <div className="card hero-app">
          <div className="ring" />
          <span className="tg">
            <i /> Automação ativa · {MODE_LABEL[user.publishMode]}
          </span>
          <h2>Seu marketing trabalhando por você.</h2>
          <p>
            {plural(prox.length, "publicação", "publicações")} nos próximos dias.{" "}
            {pending ? `${plural(pending, "conteúdo aguardando", "conteúdos aguardando")} sua aprovação.` : "Nenhuma pendência de aprovação."}
            {failed ? ` ${plural(failed, "publicação", "publicações")} com falha — veja em Redes sociais.` : ""}
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
            <Link className="btn btn-sm" style={{ background: "#fff", color: "var(--p3)" }} href="/app/planejamento">
              {pending ? "Revisar e aprovar" : "Gerar planejamento"}
            </Link>
            <Link className="btn btn-sm" style={{ background: "rgba(255,255,255,.18)", color: "#fff" }} href="/app/video">
              Criar vídeo
            </Link>
          </div>
        </div>
        <div className="card">
          <div className="ch">
            <h3>Créditos de vídeo</h3>
            <span className="chip">{plan.name}</span>
          </div>
          {plan.videos ? (
            <>
              <div className="stat">
                <span className="val">
                  {usage.remaining}
                  <span style={{ fontSize: 16, color: "var(--mut)" }}> / {usage.limit}</span>
                </span>
                <span className="lbl">vídeos restantes em {monthName}</span>
              </div>
              <div className="prog">
                <i style={{ width: `${(usage.used / usage.limit) * 100}%` }} />
              </div>
              <p className="sub" style={{ marginTop: 10 }}>
                Renova em {fmtDM(usage.renewsAt)}
              </p>
            </>
          ) : (
            <p className="sub">
              Seu plano não inclui vídeos com avatar. <Link className="link" href="/app/perfil#assinatura">Conhecer o Profissional</Link>
            </p>
          )}
        </div>
      </div>

      <div className="g4 mt">
        <Stat label="Posts planejados" value={pad2(postsThis)} delta={delta(postsThis, postsPrev, `vs. ${prevName}`)} />
        <Stat label="Vídeos com IA" value={pad2(vidsThis)} delta={delta(vidsThis, vidsPrev, `vs. ${prevName}`)} />
        <Stat label="Publicações feitas" value={pad2(pubThis)} delta={pubThis ? `${Math.round((onTime / pubThis) * 100)}% no horário` : ""} />
        <Stat label="Leads registrados" value={pad2(leadsThis)} delta={delta(leadsThis, leadsPrev, `vs. ${prevName}`)} />
      </div>

      <div className="g2 mt">
        <div className="card">
          <div className="ch">
            <div>
              <h3>Próximas publicações</h3>
              <span className="sub">Agendadas automaticamente</span>
            </div>
            <Link className="btn btn-g btn-sm" href="/app/calendario">
              Ver calendário →
            </Link>
          </div>
          {prox.length ? (
            prox.map((p) => {
              const lp = localParts(p.scheduledAt);
              return (
                <div className="list-i" key={p.id}>
                  <div className="dayb">
                    <small>{WEEKDAYS_SHORT[lp.wd]}</small>
                    <b>{lp.d}</b>
                  </div>
                  <div className="t">
                    <b>{p.title}</b>
                    <small>
                      {CHANNEL_LABEL[p.channel]} · {FORMAT_LABEL[p.format]}
                      {p.status === "rascunho" ? " · aguardando aprovação" : ""}
                    </small>
                  </div>
                  <span className={`chip ${p.format === "video" ? "" : "gr"}`}>{p.format === "video" ? "Avatar" : "Arte"}</span>
                </div>
              );
            })
          ) : (
            <Empty>
              Nada agendado ainda.
              <br />
              <Link className="link" href="/app/planejamento">
                Gere seu planejamento de 30 dias
              </Link>
            </Empty>
          )}
        </div>
        <div className="card">
          <div className="ch">
            <div>
              <h3>Alcance das últimas 4 semanas</h3>
              <span className="sub">Instagram + Facebook + TikTok</span>
            </div>
          </div>
          {hasReach ? (
            <>
              <div className="chart">
                {weeks.map((w) => (
                  <div className="c" key={w.label}>
                    <div style={{ display: "flex", gap: 4, alignItems: "flex-end", height: "100%", width: "100%", justifyContent: "center" }}>
                      <i style={{ height: `${(w.video / maxReach) * 100}%` }} title={`${w.video.toLocaleString("pt-BR")} com vídeo`} />
                      <i className="b" style={{ height: `${(w.art / maxReach) * 100}%` }} title={`${w.art.toLocaleString("pt-BR")} com artes`} />
                    </div>
                    <small>{w.label}</small>
                  </div>
                ))}
              </div>
              <div className="legend" style={{ marginTop: 10 }}>
                <span>
                  <i style={{ background: "var(--p)" }} />
                  Com vídeos de avatar
                </span>
                <span>
                  <i style={{ background: "var(--lav2)" }} />
                  Só artes
                </span>
              </div>
            </>
          ) : (
            <Empty>Os números de alcance aparecem depois das primeiras publicações nas contas conectadas.</Empty>
          )}
        </div>
      </div>
    </>
  );
}
