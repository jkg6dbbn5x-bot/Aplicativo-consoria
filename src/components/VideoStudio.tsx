"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Channel, Tone } from "@/lib/db/schema";
import { CHANNEL_LABEL, TONES, spokenText } from "@/lib/content";
import { checkCompliance } from "@/lib/compliance";
import { checkVideoAction, createVideoAction, generateScriptAction, scheduleVideoAction } from "@/app/actions/video";
import { Seg } from "./Seg";
import { useToast } from "./Toast";

const PERSON = `<svg class="person" viewBox="0 0 200 230"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9C7A8"/><stop offset="1" stop-color="#D5A985"/></linearGradient></defs><path d="M20 230c4-46 36-70 80-70s76 24 80 70z" fill="#1E1430"/><path d="M80 160l20 28 20-28z" fill="#fff"/><path d="M92 168l8 40 8-40-8-6z" fill="#A65FD0"/><rect x="86" y="128" width="28" height="34" rx="10" fill="url(#sk)"/><ellipse cx="100" cy="96" rx="40" ry="46" fill="url(#sk)"/><path d="M58 92c-2-34 20-52 44-52s42 16 40 50c-6-14-18-22-40-24-20 2-36 10-44 26z" fill="#3A2A1F"/><circle cx="85" cy="98" r="3.4" fill="#2A1E16"/><circle cx="115" cy="98" r="3.4" fill="#2A1E16"/><path d="M80 88q6-4 12 0M108 88q6-4 12 0" stroke="#3A2A1F" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse class="mouth" cx="100" cy="120" rx="9" ry="4.5" fill="#9A4A4A" style="transform-origin:100px 120px"/></svg>`;

const MSGS = ["Enviando roteiro…", "Sincronizando voz e lábios…", "Aplicando legendas e identidade visual…", "Finalizando vídeo…"];

type Current = { id: string; status: "gerando" | "pronto" | "falhou"; videoUrl: string | null; topic: string; error?: string | null } | null;

export function VideoStudio(props: {
  topics: string[];
  initialTopic: string;
  initialScript: string;
  tone: Tone;
  remaining: number;
  canVideo: boolean;
  avatar: { ready: boolean; label: string; created: string | null; demo: boolean };
  handle: string;
  initials: string;
  defaultWhen: string;
  connected: Channel[];
  current: Current;
}) {
  const [topic, setTopic] = useState(props.initialTopic);
  const [dur, setDur] = useState(45);
  const [tone, setTone] = useState<Tone>(props.tone);
  const [script, setScript] = useState(props.initialScript);
  const [cur, setCur] = useState<Current>(props.current);
  const [tick, setTick] = useState(0);
  const [pending, start] = useTransition();
  const [sched, setSched] = useState(false);
  const [chans, setChans] = useState<Channel[]>(props.connected.length ? props.connected.filter((c) => c !== "facebook").slice(0, 2) : ["instagram", "tiktok"]);
  const [when, setWhen] = useState(props.defaultWhen);
  const [subs, setSubs] = useState("");
  const [talking, setTalking] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const playRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const violations = useMemo(() => checkCompliance(script), [script]);

  const newScript = (patch: { topic?: string; dur?: number; tone?: Tone } = {}) => {
    const t = patch.topic ?? topic;
    const d = patch.dur ?? dur;
    const tn = patch.tone ?? tone;
    if (patch.topic) setTopic(t);
    if (patch.dur) setDur(d);
    if (patch.tone) setTone(tn);
    start(async () => {
      const r = await generateScriptAction({ topic: t, durationS: d, tone: tn });
      setScript(r.script);
      if (r.warning) toast(`Roteiro gerado (${r.warning})`);
    });
  };

  // Acompanha a produção do vídeo.
  useEffect(() => {
    if (!cur || cur.status !== "gerando") return;
    const timer = setInterval(async () => {
      setTick((x) => x + 1);
      const r = await checkVideoAction(cur.id);
      if (r.status !== "gerando") {
        setCur((c) => (c ? { ...c, status: r.status, videoUrl: r.videoUrl, error: r.error } : c));
        toast(r.status === "pronto" ? "Vídeo pronto! Confira a prévia." : `O vídeo falhou: ${r.error ?? "tente novamente"}`);
        router.refresh();
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [cur, router, toast]);

  const play = () => {
    if (playRef.current) clearInterval(playRef.current);
    const words = spokenText(script).split(/\s+/).filter(Boolean);
    let i = 0;
    setTalking(true);
    playRef.current = setInterval(() => {
      if (i >= words.length) {
        if (playRef.current) clearInterval(playRef.current);
        setTalking(false);
        setSubs("");
        return;
      }
      setSubs(words.slice(i, i + 4).join(" "));
      i += 4;
    }, 650);
  };
  useEffect(() => () => {
    if (playRef.current) clearInterval(playRef.current);
  }, []);
  useEffect(() => {
    if (cur?.status === "pronto" && !cur.videoUrl) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.status]);

  const generate = () =>
    start(async () => {
      const r = await createVideoAction({ topic, durationS: dur, tone, script });
      toast(r.message);
      if (r.ok && r.id) setCur({ id: r.id, status: "gerando", videoUrl: null, topic });
    });

  const schedule = () =>
    start(async () => {
      if (!cur) return;
      const r = await scheduleVideoAction({ videoId: cur.id, channels: chans, when });
      toast(r.message);
      if (r.ok) {
        setSched(false);
        router.refresh();
      }
    });

  const rendering = cur?.status === "gerando";
  const blocked = !props.canVideo || !props.avatar.ready || props.remaining <= 0;

  return (
    <div className="g-2-1">
      <div className="card">
        <div className="avatar-card">
          <div className="bigav">{props.initials}</div>
          <div style={{ flex: 1 }}>
            <b>Seu avatar digital</b>
            <div className="sub">
              {props.avatar.created ? `Criado em ${props.avatar.created} · voz clonada · consentimento gravado ✓` : props.avatar.demo ? "Prévia simulada até a HeyGen ser conectada" : "Configure em Meu perfil"}
            </div>
          </div>
          <span className={`chip ${props.avatar.ready ? "ok" : "wa"}`}>● {props.avatar.label}</span>
        </div>
        <div className="form mt">
          <div className="g2" style={{ gap: 14 }}>
            <div>
              <label htmlFor="assunto">Assunto</label>
              <select id="assunto" className="inp" value={topic} onChange={(e) => newScript({ topic: e.target.value })}>
                {props.topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Duração</label>
              <Seg options={[30, 45, 60]} value={dur} label={(d) => `${d}s`} onChange={(d) => newScript({ dur: d })} name="Duração" />
            </div>
          </div>
          <label>Tom</label>
          <Seg options={TONES} value={tone} onChange={(t) => newScript({ tone: t })} name="Tom" />
          <label htmlFor="roteiro">Roteiro gerado pela IA</label>
          <textarea id="roteiro" className="inp script" rows={11} value={script} onChange={(e) => setScript(e.target.value)} />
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
          ) : null}
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => newScript()}>
              ↻ Novo roteiro
            </button>
            <button
              type="button"
              className="btn btn-p btn-sm"
              disabled={pending || rendering || blocked || violations.length > 0}
              onClick={generate}
            >
              ▶ Gerar vídeo com meu avatar
            </button>
            <span className="sub">
              {props.canVideo ? `Usa 1 crédito · restam ${props.remaining}` : "Seu plano não inclui vídeos"}
            </span>
          </div>
          {rendering ? (
            <div>
              <div className="sub" style={{ marginTop: 12 }}>
                {MSGS[Math.min(3, Math.floor(tick / 3))]}
              </div>
              <div className="prog">
                <i style={{ width: `${Math.min(92, 8 + tick * 7)}%` }} />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card" style={{ textAlign: "center" }}>
        <div className="ch">
          <h3>Prévia</h3>
          <span className="chip">9:16 · legendado</span>
        </div>
        <div className="phone">
          <div className="screen">
            {cur?.status === "pronto" && cur.videoUrl ? (
              <video src={cur.videoUrl} controls playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            ) : (
              <>
                <div className="brandbar">
                  <span>● {props.handle ? `@${props.handle}` : "seu perfil"}</span>
                  <span>ConsorIA</span>
                </div>
                <div dangerouslySetInnerHTML={{ __html: PERSON.replace('class="person"', `class="person${talking ? " talk" : ""}"`) }} />
                <div className="subs">{subs ? <span>{subs}</span> : null}</div>
                <div className="cta">📲 Simule no WhatsApp</div>
                {cur?.status !== "pronto" ? (
                  <div className="ph-over">
                    {rendering ? (
                      <div>
                        <div className="spin" style={{ margin: "0 auto 10px", width: 26, height: 26 }} />
                        Renderizando…
                      </div>
                    ) : (
                      <span>
                        Gere o vídeo para
                        <br />
                        ver a prévia aqui
                      </span>
                    )}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
        {cur?.status === "pronto" ? (
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16, flexWrap: "wrap" }}>
            {!cur.videoUrl ? (
              <button type="button" className="btn btn-o btn-sm" onClick={play}>
                ↻ Repetir
              </button>
            ) : null}
            <button type="button" className="btn btn-p btn-sm" onClick={() => setSched(true)}>
              Agendar publicação
            </button>
          </div>
        ) : null}
        <p className="note">
          {props.avatar.demo
            ? "Prévia simulada. Com a HeyGen conectada, o vídeo é gerado com o rosto e a voz reais do consultor."
            : "O vídeo é gerado pela HeyGen com o rosto e a voz do consultor."}
        </p>
      </div>

      {sched && cur ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setSched(false)}>
          <div className="modal form" role="dialog" aria-modal="true" aria-labelledby="vs-t">
            <h3 id="vs-t">Agendar vídeo</h3>
            <p className="sub">{cur.topic}</p>
            <label>Canais</label>
            <div className="seg">
              {(["instagram", "tiktok", "youtube", "facebook"] as Channel[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={chans.includes(c) ? "on" : ""}
                  onClick={() => setChans((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]))}
                >
                  {CHANNEL_LABEL[c]}
                  {c === "instagram" ? " Reels" : c === "youtube" ? " Shorts" : ""}
                </button>
              ))}
            </div>
            <label htmlFor="vwhen">Data e hora</label>
            <input id="vwhen" className="inp" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
              <button type="button" className="btn btn-o btn-sm" onClick={() => setSched(false)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-p btn-sm" disabled={pending || !chans.length} onClick={schedule}>
                {pending ? <span className="spin" /> : null}Confirmar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
