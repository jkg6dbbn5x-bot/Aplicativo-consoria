"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ArtStyle, Channel, Format, Specialty, Tone } from "@/lib/db/schema";
import { CHANNEL_LABEL, FORMAT_LABEL, STYLE_LABEL, TONES } from "@/lib/content";
import { NON_COMPLIANT_SAMPLE, checkCompliance } from "@/lib/compliance";
import { generateCaptionAction, saveCreativeAction } from "@/app/actions/content";
import { ArtPreview } from "./ArtPreview";
import { Seg } from "./Seg";
import { useToast } from "./Toast";

type Initial = {
  id?: string;
  topic: string;
  format: Format;
  style: ArtStyle;
  tone: Tone;
  caption: string;
  slides: string[];
  channel: Channel;
  when: string;
  status?: string;
};

const FORMATS: Format[] = ["carrossel", "post", "stories"];
const STYLES: ArtStyle[] = ["lilas", "noite", "claro"];

export function CreativeStudio(props: {
  initial: Initial;
  topics: string[];
  profile: { name: string; handle: string; initials: string; place: string; specialty: Specialty };
}) {
  const [s, setS] = useState<Initial>(props.initial);
  const [customTopic, setCustomTopic] = useState(!props.topics.includes(props.initial.topic));
  const [pending, start] = useTransition();
  const [showSchedule, setShowSchedule] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const set = (patch: Partial<Initial>) => setS((x) => ({ ...x, ...patch }));
  const violations = useMemo(() => checkCompliance([s.caption, ...s.slides].join("\n")), [s.caption, s.slides]);
  const channels: Channel[] = s.format === "stories" ? ["instagram"] : ["instagram", "facebook", "tiktok"];

  const regenerate = (patch: Partial<Initial> = {}) => {
    const next = { ...s, ...patch };
    setS(next);
    start(async () => {
      const r = await generateCaptionAction({ topic: next.topic, tone: next.tone, format: next.format, channel: next.channel });
      setS((x) => ({ ...x, caption: r.caption, slides: r.slides }));
      toast(r.warning ? `Nova legenda gerada (${r.warning})` : r.source === "ia" ? "Nova legenda gerada pela IA" : "Nova legenda gerada");
    });
  };

  const save = () =>
    start(async () => {
      const r = await saveCreativeAction({ ...s });
      toast(r.message);
      if (r.ok) {
        setShowSchedule(false);
        if (r.id && r.id !== s.id) router.replace(`/app/criativos?post=${r.id}`);
        else router.refresh();
      }
    });

  return (
    <div className="g-1-2">
      <div className="card form">
        <label htmlFor="tema">Tema</label>
        {customTopic ? (
          <input id="tema" className="inp" value={s.topic} maxLength={140} onChange={(e) => set({ topic: e.target.value })} />
        ) : (
          <select id="tema" className="inp" value={s.topic} onChange={(e) => (e.target.value === "__outro" ? setCustomTopic(true) : regenerate({ topic: e.target.value }))}>
            {props.topics.map((t) => (
              <option key={t}>{t}</option>
            ))}
            <option value="__outro">Outro tema…</option>
          </select>
        )}
        <label>Formato</label>
        <Seg
          options={FORMATS}
          value={s.format}
          label={(f) => FORMAT_LABEL[f]}
          onChange={(f) => set({ format: f, channel: f === "stories" ? "instagram" : s.channel })}
          name="Formato"
        />
        <label>Estilo visual</label>
        <Seg options={STYLES} value={s.style} label={(v) => STYLE_LABEL[v]} onChange={(v) => set({ style: v })} name="Estilo" />
        <label>Tom</label>
        <Seg options={TONES} value={s.tone} onChange={(t) => regenerate({ tone: t })} name="Tom" />
        <label htmlFor="cap">
          Legenda <span style={{ fontWeight: 400, color: "var(--mut)" }}>(edite à vontade)</span>
        </label>
        <textarea id="cap" className="inp" rows={9} value={s.caption} onChange={(e) => set({ caption: e.target.value })} />
        {s.format !== "post" ? (
          <>
            <label htmlFor="slides">
              Textos da arte <span style={{ fontWeight: 400, color: "var(--mut)" }}>(uma lâmina por linha)</span>
            </label>
            <textarea
              id="slides"
              className="inp"
              rows={4}
              value={s.slides.join("\n")}
              onChange={(e) => set({ slides: e.target.value.split("\n") })}
            />
          </>
        ) : null}
        {violations.length ? (
          <div className="comp bad">
            <b>⚠ Bloqueado pelo filtro de conformidade</b>
            <ul>
              {violations.map((v) => (
                <li key={v.title}>
                  <b>{v.title}.</b> {v.suggestion}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="comp ok">✓ Legenda aprovada no filtro de conformidade.</div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => regenerate()}>
            {pending ? <span className="spin" style={{ borderColor: "var(--lav2)", borderTopColor: "var(--p)" }} /> : "↻"} Gerar outra
          </button>
          <button
            type="button"
            className="btn btn-o btn-sm"
            onClick={() => {
              set({ caption: NON_COMPLIANT_SAMPLE });
              toast("Exemplo de legenda com promessas proibidas");
            }}
          >
            Testar filtro de conformidade
          </button>
          <button
            type="button"
            className="btn btn-p btn-sm"
            onClick={() => (violations.length ? toast("Corrija os pontos de conformidade antes de agendar") : setShowSchedule(true))}
          >
            {s.id ? "Salvar e agendar" : "Agendar publicação"}
          </button>
        </div>
        {s.id ? (
          <p className="sub small" style={{ marginTop: 12 }}>
            Editando um conteúdo do calendário{s.status ? ` (${s.status})` : ""}.{" "}
            <a className="link" href={`/api/art/${s.id}`} target="_blank" rel="noreferrer">
              Baixar arte
            </a>
          </p>
        ) : null}
      </div>
      <div className="card">
        <div className="ch">
          <h3>Prévia</h3>
          <span className="chip">
            {FORMAT_LABEL[s.format]} · {CHANNEL_LABEL[s.channel]}
          </span>
        </div>
        <ArtPreview
          handle={props.profile.handle}
          initials={props.profile.initials}
          place={props.profile.place}
          name={props.profile.name}
          specialty={props.profile.specialty}
          format={s.format}
          style={s.style}
          slides={s.slides.filter((x) => x.trim())}
          title={s.topic}
          caption={s.caption}
        />
      </div>

      {showSchedule ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setShowSchedule(false)}>
          <div className="modal form" role="dialog" aria-modal="true" aria-labelledby="ag-t">
            <h3 id="ag-t">Agendar publicação</h3>
            <p className="sub">O agendador publica sozinho no horário escolhido.</p>
            <label>Canal</label>
            <Seg options={channels} value={channels.includes(s.channel) ? s.channel : channels[0]} label={(c) => CHANNEL_LABEL[c]} onChange={(c) => set({ channel: c })} name="Canal" />
            <label htmlFor="when">Data e hora</label>
            <input id="when" className="inp" type="datetime-local" value={s.when} onChange={(e) => set({ when: e.target.value })} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
              <button type="button" className="btn btn-o btn-sm" onClick={() => setShowSchedule(false)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-p btn-sm" disabled={pending} onClick={save}>
                {pending ? <span className="spin" /> : null}Confirmar agendamento
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
