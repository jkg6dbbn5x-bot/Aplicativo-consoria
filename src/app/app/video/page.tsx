import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, videos } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { TEMAS, initials, templateScript } from "@/lib/content";
import { addDays, fmtDM, fmtDMY, toInputValue, today, zonedTime } from "@/lib/dates";
import { PLANS } from "@/lib/plans";
import { getAccounts } from "@/lib/social";
import { avatarStatus, cycle, profileOf, videoProvider, videoUsage } from "@/lib/video";
import { Topbar } from "@/components/ui";
import { VideoStudio } from "@/components/VideoStudio";

export const metadata = { title: "Estúdio de vídeo" };
export const maxDuration = 120;

export default async function Estudio() {
  const user = await requireUser();
  const usage = await videoUsage(user);
  const { start } = cycle(user);
  const list = await db
    .select()
    .from(videos)
    .where(and(eq(videos.userId, user.id), gte(videos.createdAt, start)))
    .orderBy(desc(videos.createdAt))
    .limit(30);
  const linked = list.length
    ? await db
        .select({ videoId: posts.videoId, status: posts.status, at: posts.scheduledAt })
        .from(posts)
        .where(inArray(posts.videoId, list.map((v) => v.id)))
    : [];
  const statusOf = (vId: string, base: string) => {
    const ps = linked.filter((p) => p.videoId === vId);
    if (ps.some((p) => p.status === "publicado")) return "Publicado";
    if (ps.some((p) => p.status === "agendado")) return "Agendado";
    return base === "gerando" ? "Gerando" : base === "falhou" ? "Falhou" : "Pronto";
  };
  const dateOf = (vId: string, created: Date) => {
    const p = linked.find((x) => x.videoId === vId);
    return fmtDM(p?.at ?? created);
  };

  const topics = TEMAS[user.specialty];
  const tone = user.strategy.tone;
  const av = avatarStatus(user);
  const provider = videoProvider(user);
  const latest = list[0];
  const current =
    latest && (latest.status === "gerando" || (latest.status === "pronto" && !linked.some((p) => p.videoId === latest.id)))
      ? { id: latest.id, status: latest.status, videoUrl: latest.videoUrl, topic: latest.topic }
      : null;
  const d = addDays(today(), 1);
  const connected = (await getAccounts(user.id)).filter((a) => a.status === "ok").map((a) => a.provider);

  return (
    <>
      <Topbar title="Estúdio de vídeo" subtitle="Roteiros com IA apresentados pelo seu avatar digital" />
      {!PLANS[user.plan].videos ? (
        <div className="alert warn">
          Seu plano ({PLANS[user.plan].name}) não inclui vídeos com avatar. <a href="/app/perfil#assinatura">Ver planos</a>
        </div>
      ) : !av.ready ? (
        <div className="alert warn">
          Seu avatar ainda não está pronto: {av.label.toLowerCase()}. <a href="/app/perfil#avatar">Configurar avatar</a>
        </div>
      ) : null}
      <VideoStudio
        topics={topics}
        initialTopic={topics[1] ?? topics[0]}
        initialScript={templateScript(topics[1] ?? topics[0], 45, tone, profileOf(user))}
        tone={tone}
        remaining={usage.remaining}
        canVideo={PLANS[user.plan].videos > 0}
        avatar={{
          ready: av.ready,
          label: av.label,
          created: provider === "heygen" && user.avatarConsentAt ? fmtDMY(user.avatarConsentAt) : null,
          demo: provider === "demo",
        }}
        handle={user.igHandle.replace(/^@/, "")}
        initials={initials(user.name)}
        defaultWhen={toInputValue(zonedTime(d.y, d.m, d.d, 19))}
        connected={connected}
        current={current}
      />
      <div className="card mt">
        <h3 style={{ marginBottom: 8 }}>Vídeos deste ciclo</h3>
        {list.length ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Assunto</th>
                  <th>Duração</th>
                  <th>Data</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {list.map((v) => {
                  const st = statusOf(v.id, v.status);
                  return (
                    <tr key={v.id}>
                      <td>{v.topic}</td>
                      <td>{v.durationS}s</td>
                      <td>{dateOf(v.id, v.createdAt)}</td>
                      <td>
                        <span
                          className={`chip ${st === "Publicado" ? "ok" : st === "Falhou" ? "bd" : st === "Agendado" || st === "Gerando" ? "wa" : ""}`}
                          title={v.error ?? undefined}
                        >
                          {st}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="sub">Nenhum vídeo neste ciclo ainda.</p>
        )}
      </div>
    </>
  );
}
