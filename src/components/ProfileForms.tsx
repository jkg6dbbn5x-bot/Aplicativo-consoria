"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Specialty } from "@/lib/db/schema";
import { SPECIALTIES } from "@/lib/content";
import { changePasswordAction, consentAvatarAction, revokeAvatarAction, updateProfileAction } from "@/app/actions/profile";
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

export function ProfileForm(props: { name: string; city: string; uf: string; whatsapp: string; igHandle: string; specialty: Specialty }) {
  const [d, setD] = useState(props);
  const { pending, run } = useRun();
  return (
    <div className="form">
      <label htmlFor="pf-n">Nome</label>
      <input id="pf-n" className="inp" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      <div className="g2" style={{ gap: 10 }}>
        <div>
          <label htmlFor="pf-c">Cidade</label>
          <input id="pf-c" className="inp" value={d.city} onChange={(e) => setD({ ...d, city: e.target.value })} />
        </div>
        <div>
          <label htmlFor="pf-u">UF</label>
          <input id="pf-u" className="inp" maxLength={2} value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value })} />
        </div>
      </div>
      <div className="g2" style={{ gap: 10 }}>
        <div>
          <label htmlFor="pf-w">WhatsApp</label>
          <input id="pf-w" className="inp" placeholder="(19) 99999-0000" value={d.whatsapp} onChange={(e) => setD({ ...d, whatsapp: e.target.value })} />
        </div>
        <div>
          <label htmlFor="pf-i">Instagram</label>
          <input id="pf-i" className="inp" placeholder="@seuperfil" value={d.igHandle} onChange={(e) => setD({ ...d, igHandle: e.target.value })} />
        </div>
      </div>
      <label htmlFor="pf-s">Especialidade</label>
      <select id="pf-s" className="inp" value={d.specialty} onChange={(e) => setD({ ...d, specialty: e.target.value as Specialty })}>
        {SPECIALTIES.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <button type="button" className="btn btn-p btn-sm" style={{ marginTop: 16 }} disabled={pending} onClick={() => run(() => updateProfileAction(d))}>
        Salvar perfil
      </button>
    </div>
  );
}

export function ConsentForm({ consented }: { consented: boolean }) {
  const [ok, setOk] = useState(false);
  const { pending, run } = useRun();
  if (consented) {
    return (
      <button type="button" className="btn btn-g btn-sm" style={{ color: "var(--bad)" }} disabled={pending} onClick={() => run(() => revokeAvatarAction())}>
        Revogar consentimento
      </button>
    );
  }
  return (
    <div>
      <label className="check">
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
        Autorizo o uso da minha imagem e da minha voz para criar o meu avatar digital e gerar vídeos publicados nas minhas redes. Posso revogar a qualquer momento.
      </label>
      <button type="button" className="btn btn-p btn-sm" style={{ marginTop: 12 }} disabled={!ok || pending} onClick={() => run(() => consentAvatarAction())}>
        Registrar consentimento
      </button>
    </div>
  );
}

export function PasswordForm() {
  const [d, setD] = useState({ current: "", next: "" });
  const { pending, run } = useRun();
  return (
    <div className="form">
      <label htmlFor="pw-c">Senha atual</label>
      <input id="pw-c" className="inp" type="password" autoComplete="current-password" value={d.current} onChange={(e) => setD({ ...d, current: e.target.value })} />
      <label htmlFor="pw-n">Nova senha</label>
      <input id="pw-n" className="inp" type="password" autoComplete="new-password" value={d.next} onChange={(e) => setD({ ...d, next: e.target.value })} />
      <button type="button" className="btn btn-o btn-sm" style={{ marginTop: 14 }} disabled={pending} onClick={() => run(() => changePasswordAction(d), () => setD({ current: "", next: "" }))}>
        Alterar senha
      </button>
    </div>
  );
}
