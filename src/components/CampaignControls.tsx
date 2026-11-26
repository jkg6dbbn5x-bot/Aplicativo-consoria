"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CampaignItem, Format } from "@/lib/db/schema";
import { FORMAT_LABEL, SPECIALTIES } from "@/lib/content";
import {
  adoptCampaignAction,
  deleteCampaignAction,
  distributeCampaignAction,
  saveCampaignAction,
  toggleApproveCampaignAction,
} from "@/app/actions/campaigns";
import { useToast } from "./Toast";

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return {
    pending,
    run: (fn: () => Promise<{ ok: boolean; message: string }>, after?: () => void) =>
      start(async () => {
        const r = await fn();
        toast(r.message);
        if (r.ok) after?.();
        router.refresh();
      }),
  };
}

export function DistributeButton({ id, count }: { id: string; count: number }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-p btn-sm" disabled={pending || !count} onClick={() => run(() => distributeCampaignAction(id))}>
      {pending ? (
        <>
          <span className="spin" /> Gerando versões…
        </>
      ) : (
        `Distribuir para ${count} consultor${count === 1 ? "" : "es"}`
      )}
    </button>
  );
}

export function AdminCampaignActions({ id, approved }: { id: string; approved: boolean }) {
  const { pending, run } = useRun();
  const router = useRouter();
  return (
    <div className="row">
      <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => toggleApproveCampaignAction(id))}>
        {approved ? "Voltar para rascunho" : "Aprovar campanha"}
      </button>
      <button
        type="button"
        className="btn btn-g btn-sm"
        style={{ color: "var(--bad)" }}
        disabled={pending}
        onClick={() => {
          if (confirm("Excluir esta campanha? Os conteúdos já distribuídos continuam no calendário dos consultores.")) {
            run(() => deleteCampaignAction(id), () => router.replace("/app/campanhas"));
          }
        }}
      >
        Excluir
      </button>
    </div>
  );
}

export function AdoptButton({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-p btn-sm" disabled={pending} onClick={() => run(() => adoptCampaignAction(id))}>
      {pending ? <span className="spin" /> : null}Adicionar ao meu calendário
    </button>
  );
}

const EMPTY_ITEM: CampaignItem = { format: "carrossel", topic: "", caption: "", day: 1 };

export function NewCampaign() {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ title: "", description: "", headline: "", specialty: "Todas", items: [{ ...EMPTY_ITEM }] as CampaignItem[] });
  const { pending, run } = useRun();
  const router = useRouter();
  const setItem = (i: number, patch: Partial<CampaignItem>) => setD((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  return (
    <>
      <button type="button" className="btn btn-p btn-sm" onClick={() => setOpen(true)}>
        + Nova campanha
      </button>
      {open ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal form" role="dialog" aria-modal="true" aria-labelledby="nc-t" style={{ width: "min(680px,100%)" }}>
            <h3 id="nc-t">Nova campanha central</h3>
            <p className="sub">
              Use {"{nome}"}, {"{cidade}"} e {"{whatsapp}"} para personalizar cada versão.
            </p>
            <label htmlFor="ct">Nome da campanha</label>
            <input id="ct" className="inp" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="Ex.: Planejamento imobiliário 2027" />
            <div className="g2" style={{ gap: 10 }}>
              <div>
                <label htmlFor="ch">Chamada principal</label>
                <input id="ch" className="inp" value={d.headline} onChange={(e) => setD({ ...d, headline: e.target.value })} placeholder="Seu imóvel em 2027 começa com planejamento" />
              </div>
              <div>
                <label htmlFor="cs">Linha</label>
                <select id="cs" className="inp" value={d.specialty} onChange={(e) => setD({ ...d, specialty: e.target.value })}>
                  <option value="Todas">Todas as linhas</option>
                  {SPECIALTIES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            <label htmlFor="cd">Resumo</label>
            <input id="cd" className="inp" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="5 posts + 2 vídeos · Imóveis" />
            <label>Conteúdos</label>
            {d.items.map((it, i) => (
              <div key={i} className="card" style={{ padding: 12, marginBottom: 8 }}>
                <div className="row">
                  <select className="inp" style={{ width: 170 }} value={it.format} onChange={(e) => setItem(i, { format: e.target.value as Format })} aria-label="Formato">
                    {(["carrossel", "post", "stories", "video"] as Format[]).map((f) => (
                      <option key={f} value={f}>
                        {FORMAT_LABEL[f]}
                      </option>
                    ))}
                  </select>
                  <label className="small muted" style={{ margin: 0 }}>
                    Dia
                  </label>
                  <input className="inp" style={{ width: 70 }} type="number" min={1} max={60} value={it.day} onChange={(e) => setItem(i, { day: Number(e.target.value) })} aria-label="Dia" />
                  <button type="button" className="btn btn-g btn-sm right" onClick={() => setD((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}>
                    Remover
                  </button>
                </div>
                <input className="inp" style={{ marginTop: 8 }} placeholder="Tema / título" value={it.topic} onChange={(e) => setItem(i, { topic: e.target.value })} aria-label="Tema" />
                <textarea className="inp" style={{ marginTop: 8, minHeight: 70 }} placeholder="Legenda (use {cidade}, {nome}, {whatsapp})" value={it.caption} onChange={(e) => setItem(i, { caption: e.target.value })} aria-label="Legenda" />
              </div>
            ))}
            <button type="button" className="btn btn-o btn-sm" onClick={() => setD((x) => ({ ...x, items: [...x.items, { ...EMPTY_ITEM, day: x.items.length + 1 }] }))}>
              + Conteúdo
            </button>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
              <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-p btn-sm"
                disabled={pending}
                onClick={() =>
                  run(
                    async () => {
                      const r = await saveCampaignAction(d);
                      if (r.ok && r.id) router.replace(`/app/campanhas?c=${r.id}`);
                      return r;
                    },
                    () => setOpen(false),
                  )
                }
              >
                Salvar campanha
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
