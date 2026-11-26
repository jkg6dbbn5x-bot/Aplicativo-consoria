"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Specialty, Tone } from "@/lib/db/schema";
import { SPECIALTIES, TONES } from "@/lib/content";
import { approvePlanAction, generatePlanAction, removePostAction } from "@/app/actions/content";
import { Seg } from "./Seg";
import { useToast } from "./Toast";

export function PlanForm(props: {
  specialty: Specialty;
  posts: number;
  videos: number;
  tone: Tone;
  city: string;
  canVideo: boolean;
}) {
  const [specialty, setSpecialty] = useState<Specialty>(props.specialty);
  const [posts, setPosts] = useState(props.posts);
  const [videos, setVideos] = useState(props.canVideo ? props.videos : 0);
  const [tone, setTone] = useState<Tone>(props.tone);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const generate = () =>
    start(async () => {
      const r = await generatePlanAction({ specialty, posts, videos, tone });
      toast(r.message);
      router.refresh();
    });

  return (
    <div className="card form">
      <h3 style={{ marginBottom: 14 }}>Sua estratégia</h3>
      <label>Especialidade</label>
      <Seg options={SPECIALTIES} value={specialty} onChange={setSpecialty} name="Especialidade" />
      <label>Posts por semana</label>
      <Seg options={[2, 3, 4, 5]} value={posts} onChange={setPosts} name="Posts por semana" />
      <label>Vídeos com avatar por semana</label>
      <Seg
        options={[0, 1, 2, 3]}
        value={videos}
        onChange={setVideos}
        disabled={(v) => !props.canVideo && v > 0}
        name="Vídeos por semana"
      />
      {!props.canVideo ? <p className="sub small" style={{ marginTop: 6 }}>Seu plano não inclui vídeos com avatar.</p> : null}
      <label>Tom de comunicação</label>
      <Seg options={TONES} value={tone} onChange={setTone} name="Tom" />
      <label>Cidade para chamadas</label>
      <input className="inp" value={props.city || "Defina sua cidade em Meu perfil"} disabled />
      <button
        className="btn btn-p"
        style={{ width: "100%", justifyContent: "center", marginTop: 20 }}
        onClick={generate}
        disabled={pending}
        type="button"
      >
        {pending ? (
          <>
            <span className="spin" /> Criando seu planejamento…
          </>
        ) : (
          "✦ Gerar 30 dias de conteúdo"
        )}
      </button>
      <p className="sub" style={{ marginTop: 10, textAlign: "center" }}>
        {(posts + videos) * 4} conteúdos · {videos * 4} vídeos usam créditos
      </p>
    </div>
  );
}

export function ApproveButton({ approved }: { approved: boolean }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  if (approved) return <span className="chip ok">✓ Aprovado</span>;
  return (
    <button
      className="btn btn-p btn-sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await approvePlanAction();
          toast(r.message);
          router.refresh();
        })
      }
    >
      {pending ? <span className="spin" /> : null}Aprovar e agendar
    </button>
  );
}

export function RemoveButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <button
      className="x"
      title="Remover"
      aria-label="Remover"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await removePostAction(id);
          toast(r.message);
          router.refresh();
        })
      }
    >
      ✕
    </button>
  );
}
