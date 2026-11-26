import Link from "next/link";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";
import { CHANNEL_LABEL, FORMAT_LABEL } from "@/lib/content";
import { WEEKDAYS_SHORT, addMonths, daysInMonth, fmtHour, fmtLong, localParts, monthLabel, startOfMonth, today, weekdayOf } from "@/lib/dates";
import { Topbar } from "@/components/ui";
import { CalendarGrid, type CalCell } from "@/components/CalendarGrid";

export const metadata = { title: "Calendário" };
export const maxDuration = 300;

export default async function Calendario({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await requireUser();
  const { m: mq } = await searchParams;
  const t = today();
  const match = /^(\d{4})-(\d{2})$/.exec(mq ?? "");
  const y = match ? Number(match[1]) : t.y;
  const m = match ? Math.min(12, Math.max(1, Number(match[2]))) : t.m;
  const next = addMonths(y, m, 1);
  const prev = addMonths(y, m, -1);
  const rows = await db
    .select()
    .from(posts)
    .where(and(eq(posts.userId, user.id), gte(posts.scheduledAt, startOfMonth(y, m)), lt(posts.scheduledAt, startOfMonth(next.y, next.m))))
    .orderBy(asc(posts.scheduledAt));

  const first = weekdayOf({ y, m, d: 1 });
  const cells: CalCell[] = Array.from({ length: first }, () => ({ day: null, today: false, events: [] }));
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    cells.push({
      day: d,
      today: t.y === y && t.m === m && t.d === d,
      events: rows
        .filter((p) => localParts(p.scheduledAt).d === d)
        .map((p) => ({
          id: p.id,
          title: p.title,
          format: p.format,
          formatLabel: FORMAT_LABEL[p.format],
          channelLabel: CHANNEL_LABEL[p.channel],
          status: p.status,
          when: `${fmtLong(p.scheduledAt)} às ${fmtHour(p.scheduledAt)}`,
          caption: p.caption,
          error: p.error,
          url: p.externalUrl,
          isVideo: p.format === "video",
        })),
    });
  }
  const key = (a: { y: number; m: number }) => `${a.y}-${String(a.m).padStart(2, "0")}`;

  return (
    <>
      <Topbar
        title="Calendário de conteúdo"
        subtitle="Tudo o que está planejado, agendado e publicado"
        right={
          <div className="cal-h">
            <Link className="arrow" href={`/app/calendario?m=${key(prev)}`} aria-label="Mês anterior">
              ‹
            </Link>
            <b style={{ minWidth: 140, textAlign: "center" }}>{monthLabel(y, m)}</b>
            <Link className="arrow" href={`/app/calendario?m=${key(next)}`} aria-label="Próximo mês">
              ›
            </Link>
          </div>
        }
      />
      <div className="card">
        <div className="legend" style={{ marginBottom: 14, flexWrap: "wrap" }}>
          <span>
            <i style={{ background: "var(--okbg)" }} />
            Publicado
          </span>
          <span>
            <i style={{ background: "var(--lav)" }} />
            Arte agendada
          </span>
          <span>
            <i style={{ background: "#F6E3F1" }} />
            Vídeo com avatar
          </span>
          <span>
            <i style={{ background: "#fff", border: "1px dashed var(--p2)" }} />
            Aguardando aprovação
          </span>
          <span>
            <i style={{ background: "var(--badbg)" }} />
            Falhou
          </span>
        </div>
        <CalendarGrid cells={cells} weekdays={WEEKDAYS_SHORT} />
      </div>
    </>
  );
}
