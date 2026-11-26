"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Channel, PublishMode } from "@/lib/db/schema";
import { connectDemoAction, disconnectAction, setPublishModeAction } from "@/app/actions/social";
import { useToast } from "./Toast";

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      const r = await fn();
      toast(r.message);
      router.refresh();
    });
  return { pending, run };
}

export function ConnectButton({ channel, mode, oauthHref }: { channel: Channel; mode: "real" | "demo" | null; oauthHref: string }) {
  const { pending, run } = useRun();
  if (mode === "real") {
    return (
      <a className="btn btn-p btn-sm" href={oauthHref}>
        Conectar
      </a>
    );
  }
  if (mode === "demo") {
    return (
      <button type="button" className="btn btn-p btn-sm" disabled={pending} onClick={() => run(() => connectDemoAction(channel))}>
        {pending ? <span className="spin" /> : null}Conectar
      </button>
    );
  }
  return (
    <button type="button" className="btn btn-o btn-sm" disabled title="O administrador precisa cadastrar as chaves desta rede">
      Em breve
    </button>
  );
}

export function DisconnectButton({ channel }: { channel: Channel }) {
  const { pending, run } = useRun();
  return (
    <button type="button" className="btn btn-g btn-sm" disabled={pending} onClick={() => run(() => disconnectAction(channel))}>
      Desconectar
    </button>
  );
}

const MODES: [PublishMode, string, string][] = [
  ["auto", "Automático", "A IA publica sozinha no horário planejado"],
  ["aprov", "Aprovação antes de publicar", "Você aprova o plano do mês e a IA executa"],
  ["assist", "Publicação assistida", "Para canais sem automação: você recebe o arquivo pronto e um lembrete"],
];

export function ModePicker({ value }: { value: PublishMode }) {
  const { pending, run } = useRun();
  return (
    <div className="mode">
      {MODES.map(([k, t, d]) => (
        <button key={k} type="button" className={value === k ? "on" : ""} disabled={pending} onClick={() => run(() => setPublishModeAction(k))}>
          <b>{t}</b>
          <small>{d}</small>
        </button>
      ))}
    </div>
  );
}
