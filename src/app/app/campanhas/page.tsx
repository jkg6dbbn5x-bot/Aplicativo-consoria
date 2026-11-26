import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { campaigns, posts, users } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { FORMAT_LABEL, initials, personalize } from "@/lib/content";
import { fmtDM } from "@/lib/dates";
import { PLANS } from "@/lib/plans";
import { eligible } from "@/lib/campaigns";
import { profileOf } from "@/lib/video";
import { Topbar } from "@/components/ui";
import { AdminCampaignActions, AdoptButton, DistributeButton, NewCampaign } from "@/components/CampaignControls";

export const metadata = { title: "Biblioteca de campanhas" };
export const maxDuration = 300;

export default async function Campanhas({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const { c: sel } = await searchParams;
  const all = await db.select().from(campaigns).orderBy(desc(campaigns.approved), desc(campaigns.createdAt));
  const visible = isAdmin ? all : all.filter((c) => c.approved && (c.specialty === "Todas" || c.specialty === user.specialty));
  const current = visible.find((c) => c.id === sel) ?? visible[0];

  const consultants = isAdmin ? await db.select().from(users).where(eq(users.active, true)) : [user];
  const targets = current ? consultants.filter((u) => eligible(current, u)) : [];
  const preview = (isAdmin ? targets : [user]).slice(0, 3);
  const [{ n: mine }] = current
    ? await db
        .select({ n: sql<number>`count(*)::int` })
        .from(posts)
        .where(and(eq(posts.campaignId, current.id), eq(posts.userId, user.id)))
    : [{ n: 0 }];
  const planAllows = PLANS[user.plan].campaigns;

  return (
    <>
      <Topbar title="Biblioteca de campanhas" subtitle="Uma campanha central, personalizada para cada consultor" right={isAdmin ? <NewCampaign /> : null} />
      {!isAdmin && !planAllows ? (
        <div className="alert warn">
          A biblioteca de campanhas faz parte dos planos Profissional e Premium. <a href="/app/perfil#assinatura">Ver planos</a>
        </div>
      ) : null}
      {visible.length ? (
        <div className="g3">
          {visible.map((c) => (
            <Link key={c.id} href={`/app/campanhas?c=${c.id}`} className={`camp ${current?.id === c.id ? "on" : ""}`}>
              <span className={`chip ${c.approved ? "ok" : "gr"}`}>{c.approved ? (isAdmin ? "Aprovada" : "Disponível") : "Rascunho"}</span>
              <b>{c.title}</b>
              <small>{c.description || `${c.items.length} conteúdos · ${c.specialty}`}</small>
            </Link>
          ))}
        </div>
      ) : (
        <div className="card">
          <p className="sub">
            {isAdmin ? "Crie a primeira campanha central e distribua para todos os consultores de uma vez." : "Nenhuma campanha disponível no momento."}
          </p>
        </div>
      )}

      {current ? (
        <div className="card mt">
          <div className="ch">
            <div>
              <h3>Personalização automática</h3>
              <span className="sub">Marca · avatar · legenda · chamada · cidade — cada consultor recebe a sua versão</span>
            </div>
            {isAdmin ? (
              current.approved ? (
                <DistributeButton id={current.id} count={targets.length} />
              ) : null
            ) : planAllows && eligible(current, user) ? (
              mine ? (
                <span className="chip ok">✓ No seu calendário</span>
              ) : (
                <AdoptButton id={current.id} />
              )
            ) : null}
          </div>
          {preview.length ? (
            <div className="pers">
              {preview.map((u) => {
                const p = profileOf(u);
                const first = current.items[0];
                return (
                  <div className="card" key={u.id}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div className="av" style={{ width: 32, height: 32, fontSize: 12 }}>
                        {initials(u.name)}
                      </div>
                      <div>
                        <b style={{ fontSize: 13.5 }}>{u.name}</b>
                        <div className="sub">{[u.city, u.uf].filter(Boolean).join("/") || "Cidade não informada"}</div>
                      </div>
                    </div>
                    <div className="mini">
                      {personalize(current.headline || first?.topic || current.title, p)}
                      <small>
                        {u.name} · consultor{u.city ? ` em ${u.city}` : ""}
                      </small>
                    </div>
                    <p>“{personalize(first?.caption || "", p).slice(0, 160)}”</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="sub">Nenhum consultor elegível para esta campanha (plano ou linha).</p>
          )}
          <p className="sub" style={{ marginTop: 12 }}>
            {isAdmin
              ? `Mostrando ${preview.length} de ${targets.length} versões. ${current.distributedAt ? `Última distribuição em ${fmtDM(current.distributedAt)} (${current.distributedCount} consultores). ` : ""}Cada versão passa pelo filtro de conformidade e pela aprovação do consultor.`
              : "Os conteúdos entram no seu calendário como rascunho para você revisar e aprovar."}
          </p>
          <div className="tbl-wrap" style={{ marginTop: 10 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Dia</th>
                  <th>Formato</th>
                  <th>Tema</th>
                </tr>
              </thead>
              <tbody>
                {current.items.map((it, i) => (
                  <tr key={i}>
                    <td>+{it.day}</td>
                    <td>{FORMAT_LABEL[it.format]}</td>
                    <td>{personalize(it.topic, profileOf(user))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isAdmin ? (
            <div style={{ marginTop: 14 }}>
              <AdminCampaignActions id={current.id} approved={current.approved} />
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
