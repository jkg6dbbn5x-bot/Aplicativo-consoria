import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { usageEvents, users, videos } from "@/lib/db/schema";
import { requireAdmin } from "@/lib/auth";
import { env, integrations } from "@/lib/env";
import { RULES } from "@/lib/compliance";
import { fmtDM, fmtHour, localParts, startOfMonth } from "@/lib/dates";
import { PLANS, SUB_LABEL, brl, canOperate } from "@/lib/plans";
import { getSetting } from "@/lib/settings";
import { demoSeeded } from "@/lib/demo";
import { listHeygenAvatars, listHeygenVoices } from "@/lib/heygen";
import { videoUsage } from "@/lib/video";
import { BarRow, Stat, Topbar } from "@/components/ui";
import { DemoButtons, EditConsultant, InviteButton } from "@/components/AdminControls";

export const metadata = { title: "Painel administrativo" };
export const maxDuration = 300;

const INTEGRATIONS: [keyof ReturnType<typeof integrations>, string, string][] = [
  ["ai", "IA de texto (Claude)", "ANTHROPIC_API_KEY"],
  ["heygen", "Vídeos com avatar (HeyGen)", "HEYGEN_API_KEY"],
  ["meta", "Instagram + Facebook (Meta)", "META_APP_ID, META_APP_SECRET"],
  ["tiktok", "TikTok", "TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET"],
  ["youtube", "YouTube Shorts (Google)", "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET"],
  ["stripe", "Cobrança (Stripe)", "STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_*"],
  ["email", "E-mail de convite (Resend)", "RESEND_API_KEY"],
  ["cron", "Agendador protegido", "CRON_SECRET"],
];

// No modo demonstração estas integrações funcionam com modelos prontos ou simulação.
const SIMULATED = ["ai", "heygen", "meta", "tiktok", "youtube"];

export default async function Admin() {
  const admin = await requireAdmin();
  const { y, m } = localParts(new Date());
  const monthStart = startOfMonth(y, m);
  const all = await db.select().from(users).orderBy(asc(users.createdAt));
  const consultants = all.filter((u) => !u.email.endsWith("@consoria.demo") || env.demoMode);
  const usages = await Promise.all(consultants.map((u) => videoUsage(u)));
  const [[mins], costs, lastTick, seeded] = await Promise.all([
    db
      .select({ s: sql<number>`coalesce(sum(${videos.durationS}),0)::int` })
      .from(videos)
      .where(and(gte(videos.createdAt, monthStart), eq(videos.status, "pronto"), ne(videos.provider, "demo"))),
    db
      .select({ kind: usageEvents.kind, usd: sql<number>`coalesce(sum(${usageEvents.costUsd}),0)::float` })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, monthStart))
      .groupBy(usageEvents.kind),
    getSetting<{ at: string; summary: { publicados: number; falhas: number } }>("lastTick"),
    demoSeeded(),
  ]);
  const ints = integrations();
  const [avatars, voices] = ints.heygen
    ? await Promise.all([listHeygenAvatars().catch(() => []), listHeygenVoices().catch(() => [])])
    : [[], []];

  const paying = consultants.filter((u) => u.role !== "admin" && u.subscriptionStatus === "ativo");
  const active = consultants.filter((u) => u.role !== "admin" && u.active && canOperate(u.subscriptionStatus));
  const revenue = paying.reduce((acc, u) => acc + PLANS[u.plan].priceBRL, 0);
  const heygenUsd = costs.find((c) => c.kind === "heygen")?.usd ?? 0;
  const aiUsd = costs.find((c) => c.kind === "ia_texto")?.usd ?? 0;
  const bars = [
    { label: "HeyGen (vídeos)", usd: heygenUsd },
    { label: "IA de texto", usd: aiUsd },
    ...env.costs.fixedUsd.map((f) => ({ label: f.label, usd: f.usd })),
  ];
  const maxBar = Math.max(1, ...bars.map((b) => b.usd));
  const totalUsd = bars.reduce((a, b) => a + b.usd, 0);
  const tick = lastTick ? new Date(lastTick.at) : null;
  const tickOld = !tick || Date.now() - tick.getTime() > 30 * 60_000;

  return (
    <>
      <Topbar title="Painel administrativo" subtitle="Visão do dono da plataforma: assinantes, créditos e custos de API" />
      <div className="g4">
        <Stat label="Consultores ativos" value={active.length} small />
        <Stat label="Receita do mês" value={brl(revenue)} small />
        <Stat label="Minutos de vídeo gerados" value={Math.round(mins.s / 60)} small />
        <Stat label="Custo HeyGen no mês" value={`US$ ${heygenUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`} small />
      </div>

      <div className="card mt">
        <div className="ch">
          <div>
            <h3>Consultores</h3>
            <span className="sub">Cada um com dados, avatar, redes e créditos separados</span>
          </div>
          <InviteButton />
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Consultor</th>
                <th>Cidade</th>
                <th>Plano</th>
                <th>Vídeos usados</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {consultants.map((u, i) => {
                const us = usages[i];
                const limitHit = us.limit > 0 && us.used >= us.limit;
                const status = !u.active
                  ? ["Bloqueado", "bd"]
                  : u.inviteToken && !u.passwordHash
                    ? ["Convite pendente", "gr"]
                    : u.subscriptionStatus !== "ativo" && u.subscriptionStatus !== "teste"
                      ? [SUB_LABEL[u.subscriptionStatus], "bd"]
                      : limitHit
                        ? ["Limite atingido", "wa"]
                        : [u.subscriptionStatus === "teste" ? "Em teste" : "Ativo", "ok"];
                return (
                  <tr key={u.id}>
                    <td>
                      <b>{u.name}</b>
                      {u.role === "admin" ? <span className="chip" style={{ marginLeft: 6 }}>Admin</span> : null}
                      <div className="sub small">{u.email}</div>
                    </td>
                    <td>{[u.city, u.uf].filter(Boolean).join("/") || "—"}</td>
                    <td>{PLANS[u.plan].name}</td>
                    <td>
                      {us.limit ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div className="meter">
                            <i style={{ width: `${Math.min(100, (us.used / us.limit) * 100)}%` }} />
                          </div>
                          <small>
                            {us.used}/{us.limit}
                          </small>
                        </div>
                      ) : (
                        <small style={{ color: "var(--mut)" }}>sem vídeos</small>
                      )}
                    </td>
                    <td>
                      <span className={`chip ${status[1]}`}>{status[0]}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <EditConsultant
                        c={{
                          id: u.id,
                          name: u.name,
                          email: u.email,
                          plan: u.plan,
                          status: u.subscriptionStatus,
                          role: u.role,
                          active: u.active,
                          avatarId: u.heygenAvatarId ?? "",
                          voiceId: u.heygenVoiceId ?? "",
                          pendingInvite: !u.passwordHash,
                          consent: !!u.avatarConsentAt,
                        }}
                        avatars={avatars}
                        voices={voices}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="g2 mt">
        <div className="card">
          <h3>Consumo de APIs no mês</h3>
          <p className="sub" style={{ marginBottom: 10 }}>
            Uso registrado pelo sistema + custos fixos · total US$ {Math.round(totalUsd).toLocaleString("en-US")} (≈ {brl(totalUsd * env.costs.usdBrl)})
          </p>
          {bars.map((b) => (
            <BarRow key={b.label} label={b.label} value={b.usd} max={maxBar} display={`US$ ${b.usd.toLocaleString("en-US", { maximumFractionDigits: b.usd < 10 ? 2 : 0 })}`} cols="150px 1fr 90px" />
          ))}
        </div>
        <div className="card">
          <h3>Regras de conformidade ativas</h3>
          <p className="sub" style={{ marginBottom: 10 }}>
            Aplicadas em toda legenda, arte e roteiro
          </p>
          {RULES.map((r) => (
            <div className="list-i" key={r.title}>
              <span className="chip bd">Bloqueia</span>
              <div className="t">
                <b style={{ whiteSpace: "normal" }}>{r.title}</b>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="g2 mt">
        <div className="card">
          <h3>Integrações</h3>
          <p className="sub" style={{ marginBottom: 6 }}>
            Cada uma liga sozinha quando a chave é cadastrada nas variáveis de ambiente.
          </p>
          {INTEGRATIONS.map(([k, label, vars]) => (
            <div className="int" key={k}>
              <span className={`chip ${ints[k] ? "ok" : env.demoMode && SIMULATED.includes(k) ? "wa" : "gr"}`}>
                {ints[k] ? "✓ Ligada" : env.demoMode && SIMULATED.includes(k) ? "Simulada" : "Desligada"}
              </span>
              <div className="t">
                <b>{label}</b>
                <small>{vars}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Automação</h3>
          <p className="sub" style={{ marginBottom: 12 }}>
            O agendador publica os posts, gera os vídeos com antecedência e atualiza as métricas.
          </p>
          <div className={`alert ${tickOld ? "warn" : "ok"}`}>
            {tick
              ? `Última execução: ${fmtDM(tick)} às ${fmtHour(tick)} (${lastTick?.summary.publicados ?? 0} publicados, ${lastTick?.summary.falhas ?? 0} falhas).`
              : "O agendador ainda não rodou."}
            {tickOld ? " Confira se o cron está configurado (veja o README)." : ""}
          </div>
          <DemoButtons seeded={seeded} demoMode={env.demoMode} />
          <p className="note">
            Você está como {admin.name}. Dados de demonstração criam consultores e conteúdos de exemplo iguais aos do protótipo e podem ser removidos depois.
          </p>
        </div>
      </div>
    </>
  );
}
