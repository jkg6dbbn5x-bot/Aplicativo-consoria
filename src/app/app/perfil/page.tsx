import { requireUser } from "@/lib/auth";
import { env, integrations } from "@/lib/env";
import { fmtDM, fmtDMY } from "@/lib/dates";
import { PLANS, PLAN_IDS, SUB_LABEL, brl } from "@/lib/plans";
import { avatarStatus, cycle } from "@/lib/video";
import { Topbar } from "@/components/ui";
import { ConsentForm, PasswordForm, ProfileForm } from "@/components/ProfileForms";
import { logoutAction } from "@/app/actions/auth";

export const metadata = { title: "Meu perfil" };

export default async function Perfil({ searchParams }: { searchParams: Promise<{ assinatura?: string; bemvindo?: string; erro?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const av = avatarStatus(user);
  const stripeOn = integrations().stripe;
  const { renewsAt } = cycle(user);

  return (
    <>
      <Topbar title="Meu perfil" subtitle="Seus dados, avatar digital e assinatura" />
      {sp.bemvindo ? <div className="alert ok">Senha criada! Complete seu perfil e conecte suas redes para começar.</div> : null}
      {sp.assinatura === "ok" ? <div className="alert ok">Pagamento recebido. Sua assinatura será ativada em instantes.</div> : null}
      {sp.assinatura === "cancelada" ? <div className="alert warn">Pagamento não concluído. Você pode tentar de novo quando quiser.</div> : null}
      {sp.erro ? <div className="alert bad">{sp.erro}</div> : null}

      <div className="g2">
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Dados do consultor</h3>
          <ProfileForm
            name={user.name}
            city={user.city}
            uf={user.uf}
            whatsapp={user.whatsapp}
            igHandle={user.igHandle}
            specialty={user.specialty}
          />
        </div>
        <div className="card" id="avatar">
          <div className="ch">
            <h3>Avatar digital</h3>
            <span className={`chip ${av.ready ? "ok" : "wa"}`}>● {av.label}</span>
          </div>
          <p className="sub" style={{ marginBottom: 12 }}>
            O avatar usa o seu rosto e a sua voz para apresentar os roteiros. Ele só é criado com a sua autorização, como a HeyGen exige.
          </p>
          <ol className="small" style={{ paddingLeft: 18, color: "var(--ink2)", marginBottom: 14, lineHeight: 1.7 }}>
            <li>Registre abaixo o seu consentimento.</li>
            <li>Grave o vídeo de treino (2 a 5 minutos, olhando para a câmera) seguindo o roteiro que o administrador enviar.</li>
            <li>O administrador cria o avatar e a voz na HeyGen e vincula à sua conta.</li>
          </ol>
          {user.avatarConsentAt ? (
            <p className="small" style={{ marginBottom: 10 }}>
              Consentimento registrado em {fmtDMY(user.avatarConsentAt)}.
            </p>
          ) : null}
          <ConsentForm consented={!!user.avatarConsentAt} />
        </div>
      </div>

      <div className="card mt" id="assinatura">
        <div className="ch">
          <div>
            <h3>Assinatura</h3>
            <span className="sub">
              Plano {PLANS[user.plan].name} · {SUB_LABEL[user.subscriptionStatus]} · créditos renovam em {fmtDM(renewsAt)}
            </span>
          </div>
          {stripeOn && user.stripeCustomerId ? (
            <a className="btn btn-o btn-sm" href="/api/billing/portal">
              Gerenciar pagamento
            </a>
          ) : null}
        </div>
        <div className="plans3">
          {PLAN_IDS.map((id) => {
            const p = PLANS[id];
            const current = user.plan === id;
            return (
              <div key={id} className={`plan ${current ? "cur" : ""}`}>
                {id === "profissional" ? <span className="flag">Foco comercial</span> : null}
                <h4>{p.name}</h4>
                <div className="price">
                  {brl(p.priceBRL)}
                  <small>/mês</small>
                </div>
                <span className={`chip ${id === "essencial" ? "gr" : ""}`}>{p.tag}</span>
                <ul>
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
                <div style={{ marginTop: 14 }}>
                  {current && user.subscriptionStatus === "ativo" ? (
                    <span className="chip ok">Seu plano</span>
                  ) : stripeOn ? (
                    <a className="btn btn-p btn-sm" href={`/api/billing/checkout?plan=${id}`}>
                      {current ? "Ativar assinatura" : user.stripeSubscriptionId ? "Mudar para este plano" : "Assinar"}
                    </a>
                  ) : current ? (
                    <span className="chip">Seu plano</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        {!stripeOn ? (
          <p className="note">
            {env.demoMode ? "Cobrança simulada no modo demonstração. " : ""}O pagamento online é ligado quando o Stripe é configurado; até lá o administrador define o plano no painel.
          </p>
        ) : null}
      </div>

      <div className="g2 mt">
        <div className="card">
          <h3 style={{ marginBottom: 12 }}>Segurança</h3>
          <PasswordForm />
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Conta</h3>
          <dl className="kv">
            <dt>E-mail</dt>
            <dd>{user.email}</dd>
            <dt>Página de captação</dt>
            <dd>
              <a className="link" href={`/c/${user.slug}`} target="_blank" rel="noreferrer">
                {env.appUrl.replace(/^https?:\/\//, "")}/c/{user.slug}
              </a>
            </dd>
            <dt>Cliente desde</dt>
            <dd>{fmtDMY(user.createdAt)}</dd>
          </dl>
          <form action={logoutAction} style={{ marginTop: 16 }}>
            <button className="btn btn-o btn-sm" type="submit">
              Sair da conta
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
