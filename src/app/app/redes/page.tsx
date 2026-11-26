import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, type Channel } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { CHANNEL_LABEL } from "@/lib/content";
import { fmtDM } from "@/lib/dates";
import { channelAvailable, getAccounts, isDemoAccount, providerOf } from "@/lib/social";
import { Topbar } from "@/components/ui";
import { ConnectButton, DisconnectButton, ModePicker } from "@/components/SocialControls";

export const metadata = { title: "Redes sociais" };

const NETS: [Channel, string, string][] = [
  ["instagram", "linear-gradient(45deg,#F58529,#DD2A7B,#8134AF)", "Conta profissional · publicação direta"],
  ["facebook", "#1877F2", "Página · publicação direta"],
  ["tiktok", "#111", "Publicação direta após auditoria do app"],
  ["youtube", "#FF0000", "Shorts · publicação pela API"],
];

const ERRORS: Record<string, string> = {
  estado: "A conexão expirou ou foi aberta em outra sessão. Tente de novo.",
  negado: "Você cancelou a autorização na rede social.",
  sem_pagina: "Não encontramos uma Página do Facebook na sua conta. O Instagram precisa estar ligado a uma Página.",
  falha: "A rede social recusou a conexão. Tente novamente em instantes.",
};

export default async function Redes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; msg?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const accounts = await getAccounts(user.id);
  const recent = await db
    .select()
    .from(posts)
    .where(and(eq(posts.userId, user.id), inArray(posts.status, ["publicado", "falhou", "manual"])))
    .orderBy(desc(posts.scheduledAt))
    .limit(8);

  return (
    <>
      <Topbar title="Redes sociais" subtitle="Conecte suas contas e escolha como a publicação acontece" />
      {sp.ok ? <div className="alert ok">Conta conectada com sucesso.</div> : null}
      {sp.erro ? (
        <div className="alert bad">
          {ERRORS[sp.erro] ?? "Não foi possível conectar."}
          {sp.msg ? ` (${sp.msg})` : ""}
        </div>
      ) : null}
      <div className="g2">
        {NETS.map(([ch, color, desc]) => {
          // Fora do modo demonstração, contas simuladas contam como não conectadas.
          const acc = accounts.find((a) => a.provider === ch && (env.demoMode || !isDemoAccount(a)));
          const mode = channelAvailable(ch);
          return (
            <div className="net" key={ch}>
              <div className="lg" style={{ background: color }}>
                {CHANNEL_LABEL[ch][0]}
              </div>
              <div className="t">
                <b>{CHANNEL_LABEL[ch]}</b>
                <small>
                  {acc
                    ? acc.status === "erro"
                      ? `Reconecte a conta · ${acc.error ?? "acesso expirado"}`
                      : `Conectado · ${acc.name}${isDemoAccount(acc) ? " (simulação)" : ""}`
                    : desc}
                </small>
              </div>
              {acc && acc.status === "ok" ? (
                <>
                  <span className="chip ok">● Conectado</span>
                  <DisconnectButton channel={ch} />
                </>
              ) : (
                <ConnectButton channel={ch} mode={mode} oauthHref={`/api/oauth/${providerOf(ch)}/start`} />
              )}
            </div>
          );
        })}
      </div>
      <div className="card mt">
        <h3>Modo de publicação</h3>
        <p className="sub" style={{ marginBottom: 14 }}>
          Você decide quanto controle quer ter.
        </p>
        <ModePicker value={user.publishMode} />
      </div>
      <div className="card mt">
        <div className="ch">
          <h3>Últimas publicações</h3>
        </div>
        {recent.length ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Conteúdo</th>
                  <th>Canal</th>
                  <th>Data</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.externalUrl ? (
                        <a className="link" href={p.externalUrl} target="_blank" rel="noreferrer">
                          {p.title}
                        </a>
                      ) : (
                        p.title
                      )}
                    </td>
                    <td>{CHANNEL_LABEL[p.channel]}</td>
                    <td>{fmtDM(p.publishedAt ?? p.scheduledAt)}</td>
                    <td>
                      {p.status === "publicado" ? (
                        <span className="chip ok">Publicado</span>
                      ) : p.status === "manual" ? (
                        <span className="chip wa">Publicar manualmente</span>
                      ) : (
                        <span className="chip bd" title={p.error ?? undefined}>
                          {p.error?.startsWith("Falhou") ? p.error : `Falhou · ${p.error ?? "erro"}`}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sub">As publicações aparecem aqui assim que o agendador começar a postar.</p>
        )}
      </div>
    </>
  );
}
