"use client";

import { useActionState } from "react";
import { acceptInviteAction, loginAction, setupAction, type FormState } from "@/app/actions/auth";
import { SPECIALTIES } from "@/lib/content";

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <button className="btn btn-p" type="submit" disabled={pending}>
      {pending ? <span className="spin" /> : null}
      {children}
    </button>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, undefined);
  return (
    <form action={action} className="form">
      <label htmlFor="email">E-mail</label>
      <input className="inp" id="email" name="email" type="email" autoComplete="email" required />
      <label htmlFor="password">Senha</label>
      <input className="inp" id="password" name="password" type="password" autoComplete="current-password" required />
      {state?.error ? <p className="err">{state.error}</p> : null}
      <Submit pending={pending}>Entrar</Submit>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(setupAction, undefined);
  return (
    <form action={action} className="form">
      <label htmlFor="name">Seu nome</label>
      <input className="inp" id="name" name="name" required />
      <label htmlFor="email">E-mail</label>
      <input className="inp" id="email" name="email" type="email" autoComplete="email" required />
      <label htmlFor="password">Senha (mínimo 8 caracteres)</label>
      <input className="inp" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <div className="g2" style={{ gap: 10 }}>
        <div>
          <label htmlFor="city">Cidade</label>
          <input className="inp" id="city" name="city" placeholder="Campinas" />
        </div>
        <div>
          <label htmlFor="uf">UF</label>
          <input className="inp" id="uf" name="uf" placeholder="SP" maxLength={2} />
        </div>
      </div>
      <label htmlFor="whatsapp">WhatsApp</label>
      <input className="inp" id="whatsapp" name="whatsapp" placeholder="(19) 99999-0000" />
      <label htmlFor="specialty">Especialidade</label>
      <select className="inp" id="specialty" name="specialty" defaultValue="Imóveis">
        {SPECIALTIES.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      {state?.error ? <p className="err">{state.error}</p> : null}
      <Submit pending={pending}>Criar conta de administrador</Submit>
    </form>
  );
}

export function InviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(acceptInviteAction, undefined);
  return (
    <form action={action} className="form">
      <input type="hidden" name="token" value={token} />
      <label htmlFor="password">Crie uma senha (mínimo 8 caracteres)</label>
      <input className="inp" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <label htmlFor="confirm">Repita a senha</label>
      <input className="inp" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      {state?.error ? <p className="err">{state.error}</p> : null}
      <Submit pending={pending}>Criar senha e entrar</Submit>
    </form>
  );
}
