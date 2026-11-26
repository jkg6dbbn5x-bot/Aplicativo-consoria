"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approvePostAction, markPublishedAction, publishNowAction, removePostAction } from "@/app/actions/content";
import { useToast } from "./Toast";

export type CalEvent = {
  id: string;
  title: string;
  format: string;
  formatLabel: string;
  channelLabel: string;
  status: string;
  when: string;
  caption: string;
  error: string | null;
  url: string | null;
  isVideo: boolean;
};

export type CalCell = { day: number | null; today: boolean; events: CalEvent[] };

const STATUS_LABEL: Record<string, string> = {
  rascunho: "Aguardando aprovação",
  agendado: "Agendado",
  publicando: "Publicando",
  publicado: "Publicado",
  falhou: "Falhou",
  manual: "Publicar manualmente",
};
const STATUS_CHIP: Record<string, string> = { publicado: "ok", rascunho: "wa", falhou: "bd", manual: "wa" };

function evClass(e: CalEvent) {
  if (e.status === "publicado") return "done";
  if (e.status === "falhou") return "fail";
  if (e.status === "manual") return "man";
  if (e.status === "rascunho") return "draft";
  return e.isVideo ? "vid" : "";
}

export function CalendarGrid({ cells, weekdays }: { cells: CalCell[]; weekdays: string[] }) {
  const [open, setOpen] = useState<CalEvent | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      const r = await fn();
      toast(r.message);
      if (r.ok) setOpen(null);
      router.refresh();
    });

  return (
    <>
      <div className="cal">
        {weekdays.map((d) => (
          <div className="dw" key={d}>
            {d}
          </div>
        ))}
        {cells.map((c, i) =>
          c.day === null ? (
            <div className="cd out" key={`o${i}`} />
          ) : (
            <div className={`cd ${c.today ? "today" : ""}`} key={`d${c.day}`}>
              <span className="n">{c.day}</span>
              {c.events.slice(0, 3).map((e) => (
                <button type="button" key={e.id} className={`ev ${evClass(e)}`} onClick={() => setOpen(e)} title={e.title}>
                  {e.isVideo ? "▶ " : ""}
                  {e.title}
                </button>
              ))}
              {c.events.length > 3 ? <small style={{ color: "var(--mut)" }}>+{c.events.length - 3}</small> : null}
            </div>
          ),
        )}
      </div>

      {open ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ev-t">
            <span className={`chip ${STATUS_CHIP[open.status] ?? ""}`}>{STATUS_LABEL[open.status] ?? open.status}</span>
            <h3 id="ev-t" style={{ marginTop: 10 }}>
              {open.title}
            </h3>
            <p className="sub">
              {open.when} · {open.channelLabel} · {open.formatLabel}
            </p>
            {open.error ? <div className="alert bad" style={{ marginTop: 12 }}>{open.error}</div> : null}
            <div className="script" style={{ marginTop: 14, maxHeight: 200 }}>
              {open.caption || "Sem legenda."}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16, flexWrap: "wrap" }}>
              {open.url ? (
                <a className="btn btn-o btn-sm" href={open.url} target="_blank" rel="noreferrer">
                  Ver na rede ↗
                </a>
              ) : null}
              {!open.isVideo ? (
                <a className="btn btn-o btn-sm" href={`/api/art/${open.id}`} target="_blank" rel="noreferrer">
                  Baixar arte
                </a>
              ) : null}
              {open.status !== "publicado" && !open.isVideo ? (
                <Link className="btn btn-o btn-sm" href={`/app/criativos?post=${open.id}`}>
                  Editar
                </Link>
              ) : null}
              {open.status !== "publicado" ? (
                <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => removePostAction(open.id))}>
                  Remover
                </button>
              ) : null}
              {open.status === "manual" || open.status === "falhou" ? (
                <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => markPublishedAction(open.id))}>
                  Já publiquei
                </button>
              ) : null}
              {open.status === "rascunho" ? (
                <button type="button" className="btn btn-p btn-sm" disabled={pending} onClick={() => run(() => approvePostAction(open.id))}>
                  Aprovar
                </button>
              ) : null}
              {open.status === "agendado" || open.status === "falhou" ? (
                <button type="button" className="btn btn-p btn-sm" disabled={pending} onClick={() => run(() => publishNowAction(open.id))}>
                  {pending ? <span className="spin" /> : null}Publicar agora
                </button>
              ) : null}
              <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(null)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
