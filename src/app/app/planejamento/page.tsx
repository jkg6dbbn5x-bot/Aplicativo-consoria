import Link from "next/link";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { CHANNEL_LABEL, FORMAT_LABEL } from "@/lib/content";
import { fmtDM, fmtHour, fmtWeekday } from "@/lib/dates";
import { PLANS } from "@/lib/plans";
import { aiEnabled } from "@/lib/ai";
import { Topbar } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ApproveButton, PlanForm, RemoveButton } from "@/components/PlanForm";

export const metadata = { title: "Planejamento IA" };
// A geração do plano pela IA pode levar alguns minutos.
export const maxDuration = 300;

export default async function Planejamento() {
  const user = await requireUser();
  const now = new Date();
  const rows = await db
    .select()
    .from(posts)
    .where(and(eq(posts.userId, user.id), eq(posts.source, "plano"), gte(posts.scheduledAt, now), inArray(posts.status, ["rascunho", "agendado"])))
    .orderBy(asc(posts.scheduledAt));
  const drafts = rows.filter((r) => r.status === "rascunho");
  const shown = drafts.length ? drafts : rows;
  const first = shown[0]?.scheduledAt;
  const last = shown[shown.length - 1]?.scheduledAt;

  return (
    <>
      <Topbar title="Planejamento com IA" subtitle="A IA monta 30 dias de conteúdo a partir da sua estratégia" />
      {!aiEnabled() ? (
        <div className="alert info">
          A IA de texto ainda não está ligada (falta a chave da Anthropic). Os conteúdos usam os modelos prontos aprovados pelo filtro de conformidade.
        </div>
      ) : null}
      <div className="g-1-2">
        <PlanForm
          specialty={user.specialty}
          posts={user.strategy.posts}
          videos={user.strategy.videos}
          tone={user.strategy.tone}
          city={user.city ? `${user.city}${user.uf ? `/${user.uf}` : ""}` : ""}
          canVideo={PLANS[user.plan].videos > 0}
        />
        <div className="card">
          <div className="ch">
            <div>
              <h3>Plano gerado</h3>
              <span className="sub">
                {shown.length
                  ? `${shown.length} conteúdos de ${fmtDM(first!)} a ${fmtDM(last!)} · ${drafts.length ? "revise antes de aprovar" : "aprovado e agendado"}`
                  : "Escolha a estratégia e clique em gerar"}
              </span>
            </div>
            {shown.length ? <ApproveButton approved={!drafts.length} /> : null}
          </div>
          <div className="plan-list">
            {shown.length ? (
              shown.map((g) => (
                <div className="plan-row" key={g.id}>
                  <span className="d">
                    {fmtWeekday(g.scheduledAt)} {fmtDM(g.scheduledAt)}
                  </span>
                  <div>
                    <Link href={`/app/criativos?post=${g.id}`} style={{ fontSize: 13.5, fontWeight: 600 }} title="Editar legenda e arte">
                      {g.title}
                    </Link>
                    <div className="sub">
                      {CHANNEL_LABEL[g.channel]} · {fmtHour(g.scheduledAt)}
                    </div>
                  </div>
                  <span className={`chip ${g.format === "video" ? "" : "gr"}`}>{FORMAT_LABEL[g.format]}</span>
                  <RemoveButton id={g.id} />
                </div>
              ))
            ) : (
              <div className="empty">
                <div className="ic">
                  <Icon name="plan" />
                </div>
                A IA sugere temas, formatos, horários e canais.
                <br />
                Você revisa, remove o que não quiser e aprova.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
