import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { TEMAS, initials, templateCaption, templateSlides } from "@/lib/content";
import { addDays, toInputValue, today, zonedTime } from "@/lib/dates";
import { profileOf } from "@/lib/video";
import { Topbar } from "@/components/ui";
import { CreativeStudio } from "@/components/CreativeStudio";

export const metadata = { title: "Gerador de criativos" };
export const maxDuration = 120;

export default async function Criativos({ searchParams }: { searchParams: Promise<{ post?: string; tema?: string }> }) {
  const user = await requireUser();
  const { post: postId, tema } = await searchParams;
  const profile = profileOf(user);
  const topics = TEMAS[user.specialty];
  const [editing] = postId
    ? await db.select().from(posts).where(and(eq(posts.id, postId), eq(posts.userId, user.id))).limit(1)
    : [];
  const d = addDays(today(), 2);
  const topic = editing?.title ?? (tema && tema.length < 140 ? tema : topics[0]);

  const initial =
    editing && editing.format !== "video"
      ? {
          id: editing.id,
          topic: editing.title,
          format: editing.format,
          style: editing.style,
          tone: editing.tone,
          caption: editing.caption,
          slides: editing.slides,
          channel: editing.channel,
          when: toInputValue(editing.scheduledAt.getTime() > Date.now() ? editing.scheduledAt : zonedTime(d.y, d.m, d.d, 12)),
          status: editing.status,
        }
      : {
          topic,
          format: "carrossel" as const,
          style: "lilas" as const,
          tone: user.strategy.tone,
          caption: templateCaption(topic, user.strategy.tone, profile),
          slides: templateSlides(topic, profile),
          channel: "instagram" as const,
          when: toInputValue(zonedTime(d.y, d.m, d.d, 12)),
        };

  return (
    <>
      <Topbar title="Gerador de criativos" subtitle="Artes, carrosséis, stories e legendas com a sua identidade" />
      {editing?.format === "video" ? (
        <div className="alert info">Este conteúdo é um vídeo com avatar. Edite o roteiro no Estúdio de vídeo.</div>
      ) : null}
      <CreativeStudio
        key={initial.id ?? "novo"}
        initial={initial}
        topics={topics.includes(topic) ? topics : [topic, ...topics]}
        profile={{
          name: user.name,
          handle: user.igHandle.replace(/^@/, ""),
          initials: initials(user.name),
          place: [user.city, user.uf].filter(Boolean).join(", "),
          specialty: user.specialty,
        }}
      />
    </>
  );
}
