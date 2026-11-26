"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LeadStage } from "@/lib/db/schema";
import { createLeadAction, deleteLeadAction, moveLeadAction, updateLeadAction } from "@/app/actions/leads";
import { useToast } from "./Toast";

export type LeadCard = {
  id: string;
  name: string;
  phone: string;
  interest: string;
  source: string;
  stage: LeadStage;
  notes: string;
  created: string;
  whatsapp: string | null;
};

const COLS: [LeadStage, string][] = [
  ["novo", "Novos"],
  ["contato", "Em contato"],
  ["reuniao", "Reunião marcada"],
  ["proposta", "Proposta enviada"],
  ["fechado", "Venda fechada"],
];
const SOURCES = ["Instagram", "Reels", "TikTok", "Facebook", "YouTube", "WhatsApp", "Indicação"];

export function LeadsBoard({ initial }: { initial: LeadCard[] }) {
  const [items, setItems] = useState(initial);
  const [over, setOver] = useState<LeadStage | null>(null);
  const [open, setOpen] = useState<LeadCard | null>(null);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  useEffect(() => setItems(initial), [initial]);

  const move = (id: string, stage: LeadStage) => {
    const l = items.find((x) => x.id === id);
    if (!l || l.stage === stage) return;
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, stage } : x)));
    start(async () => {
      const r = await moveLeadAction(id, stage);
      if (!r.ok) toast(r.message);
      else toast(`${l.name} → ${COLS.find((c) => c[0] === stage)?.[1]}`);
      router.refresh();
    });
  };

  return (
    <>
      <div className="kb">
        {COLS.map(([k, n]) => {
          const ls = items.filter((l) => l.stage === k);
          return (
            <div
              key={k}
              className={`col ${over === k ? "over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(k);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                move(e.dataTransfer.getData("text/plain"), k);
              }}
            >
              <h4>
                {n}
                <span>{ls.length}</span>
              </h4>
              {ls.map((l) => (
                <div
                  key={l.id}
                  className="lcard"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", l.id)}
                  onClick={() => setOpen(l)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && setOpen(l)}
                >
                  <b>{l.name}</b>
                  {l.interest}
                  <div className="m">
                    <span>via {l.source}</span>
                    {k === "fechado" ? <span className="chip ok">✓</span> : null}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      {open ? (
        <LeadModal
          lead={open}
          pending={pending}
          onClose={() => setOpen(null)}
          onMove={(stage) => {
            move(open.id, stage);
            setOpen(null);
          }}
          onSave={(data) =>
            start(async () => {
              const r = await updateLeadAction(open.id, data);
              toast(r.message);
              if (r.ok) setOpen(null);
              router.refresh();
            })
          }
          onDelete={() =>
            start(async () => {
              const r = await deleteLeadAction(open.id);
              toast(r.message);
              setOpen(null);
              router.refresh();
            })
          }
        />
      ) : null}
    </>
  );
}

function LeadModal(props: {
  lead: LeadCard;
  pending: boolean;
  onClose: () => void;
  onMove: (s: LeadStage) => void;
  onSave: (d: { name: string; phone: string; interest: string; notes: string }) => void;
  onDelete: () => void;
}) {
  const [d, setD] = useState({ name: props.lead.name, phone: props.lead.phone, interest: props.lead.interest, notes: props.lead.notes });
  const idx = COLS.findIndex((c) => c[0] === props.lead.stage);
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="modal form" role="dialog" aria-modal="true" aria-labelledby="ld-t">
        <h3 id="ld-t">{props.lead.name}</h3>
        <p className="sub">
          Chegou em {props.lead.created} via {props.lead.source}
        </p>
        <label htmlFor="ln">Nome</label>
        <input id="ln" className="inp" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        <div className="g2" style={{ gap: 10 }}>
          <div>
            <label htmlFor="lp">WhatsApp</label>
            <input id="lp" className="inp" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
          </div>
          <div>
            <label htmlFor="li">Interesse</label>
            <input id="li" className="inp" value={d.interest} onChange={(e) => setD({ ...d, interest: e.target.value })} />
          </div>
        </div>
        <label htmlFor="lo">Anotações</label>
        <textarea id="lo" className="inp" rows={3} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
        <label>Etapa</label>
        <div className="seg">
          {COLS.map(([k, n]) => (
            <button key={k} type="button" className={props.lead.stage === k ? "on" : ""} onClick={() => props.onMove(k)}>
              {n}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
          {props.lead.whatsapp ? (
            <a className="btn btn-o btn-sm" href={props.lead.whatsapp} target="_blank" rel="noreferrer">
              Abrir WhatsApp ↗
            </a>
          ) : null}
          <button type="button" className="btn btn-g btn-sm" disabled={props.pending} onClick={props.onDelete} style={{ color: "var(--bad)" }}>
            Excluir
          </button>
          <span className="right" />
          {idx < COLS.length - 1 ? (
            <button type="button" className="btn btn-o btn-sm" onClick={() => props.onMove(COLS[idx + 1][0])}>
              Avançar etapa →
            </button>
          ) : null}
          <button type="button" className="btn btn-p btn-sm" disabled={props.pending} onClick={() => props.onSave(d)}>
            Salvar
          </button>
        </div>
      </div>
    </div>
  );
}

export function NewLeadButton() {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ name: "", phone: "", interest: "", source: "Instagram" });
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <>
      <button type="button" className="btn btn-p btn-sm" onClick={() => setOpen(true)}>
        + Novo lead
      </button>
      {open ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nl-t">
            <h3 id="nl-t">Novo lead</h3>
            <div className="form" style={{ marginTop: 12 }}>
              <label htmlFor="nln">Nome</label>
              <input id="nln" className="inp" autoFocus placeholder="Ex.: Joana Martins" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
              <label htmlFor="nlp">WhatsApp</label>
              <input id="nlp" className="inp" placeholder="(19) 99999-0000" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
              <label htmlFor="nli">Interesse</label>
              <input id="nli" className="inp" placeholder="Ex.: Imóvel · R$ 300 mil" value={d.interest} onChange={(e) => setD({ ...d, interest: e.target.value })} />
              <label htmlFor="nlo">Origem</label>
              <select id="nlo" className="inp" value={d.source} onChange={(e) => setD({ ...d, source: e.target.value })}>
                {SOURCES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
              <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-p btn-sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await createLeadAction(d);
                    toast(r.message);
                    if (r.ok) {
                      setOpen(false);
                      setD({ name: "", phone: "", interest: "", source: "Instagram" });
                      router.refresh();
                    }
                  })
                }
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function CopyField({ value, label }: { value: string; label: string }) {
  const toast = useToast();
  return (
    <div className="copy">
      <input className="inp" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="btn btn-o btn-sm"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast("Link copiado");
          } catch {
            toast("Copie o link selecionado");
          }
        }}
      >
        Copiar
      </button>
    </div>
  );
}
