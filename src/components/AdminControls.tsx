"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PlanId, Role, Specialty, SubStatus } from "@/lib/db/schema";
import { SPECIALTIES } from "@/lib/content";
import {
  inviteConsultantAction,
  newInviteLinkAction,
  removeDemoAction,
  runTickAction,
  seedDemoAction,
  updateConsultantAction,
} from "@/app/actions/admin";
import { CopyField } from "./LeadsBoard";
import { useToast } from "./Toast";

const PLAN_OPTS: [PlanId, string][] = [
  ["essencial", "Essencial · R$ 197"],
  ["profissional", "Profissional · R$ 397"],
  ["premium", "Premium · R$ 697"],
];
const STATUS_OPTS: [SubStatus, string][] = [
  ["teste", "Em teste"],
  ["ativo", "Ativo"],
  ["inadimplente", "Pagamento pendente"],
  ["cancelado", "Cancelado"],
];

function useRun() {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return {
    pending,
    run: <T extends { ok: boolean; message: string }>(fn: () => Promise<T>, after?: (r: T) => void) =>
      start(async () => {
        const r = await fn();
        toast(r.message);
        after?.(r);
        router.refresh();
      }),
  };
}

export function InviteButton() {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [d, setD] = useState({ name: "", email: "", city: "", uf: "", whatsapp: "", plan: "profissional" as PlanId, specialty: "Imóveis" as Specialty });
  const { pending, run } = useRun();
  const close = () => {
    setOpen(false);
    setLink(null);
    setD({ name: "", email: "", city: "", uf: "", whatsapp: "", plan: "profissional", specialty: "Imóveis" });
  };
  return (
    <>
      <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(true)}>
        + Convidar consultor
      </button>
      {open ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && close()}>
          <div className="modal form" role="dialog" aria-modal="true" aria-labelledby="ic-t">
            <h3 id="ic-t">Convidar consultor</h3>
            {link ? (
              <>
                <p className="sub" style={{ marginBottom: 12 }}>
                  Envie este link para o consultor criar a senha (vale por 7 dias):
                </p>
                <CopyField value={link} label="Link de convite" />
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 18 }}>
                  <button type="button" className="btn btn-p btn-sm" onClick={close}>
                    Concluir
                  </button>
                </div>
              </>
            ) : (
              <>
                <label htmlFor="iv-n">Nome</label>
                <input id="iv-n" className="inp" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
                <label htmlFor="iv-e">E-mail</label>
                <input id="iv-e" className="inp" type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} />
                <div className="g2" style={{ gap: 10 }}>
                  <div>
                    <label htmlFor="iv-c">Cidade</label>
                    <input id="iv-c" className="inp" value={d.city} onChange={(e) => setD({ ...d, city: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor="iv-u">UF</label>
                    <input id="iv-u" className="inp" maxLength={2} value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value })} />
                  </div>
                </div>
                <label htmlFor="iv-w">WhatsApp</label>
                <input id="iv-w" className="inp" value={d.whatsapp} onChange={(e) => setD({ ...d, whatsapp: e.target.value })} />
                <div className="g2" style={{ gap: 10 }}>
                  <div>
                    <label htmlFor="iv-p">Plano</label>
                    <select id="iv-p" className="inp" value={d.plan} onChange={(e) => setD({ ...d, plan: e.target.value as PlanId })}>
                      {PLAN_OPTS.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="iv-s">Especialidade</label>
                    <select id="iv-s" className="inp" value={d.specialty} onChange={(e) => setD({ ...d, specialty: e.target.value as Specialty })}>
                      {SPECIALTIES.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 18 }}>
                  <button type="button" className="btn btn-o btn-sm" onClick={close}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-p btn-sm"
                    disabled={pending}
                    onClick={() => run(() => inviteConsultantAction(d), (r) => r.ok && r.link && setLink(r.link))}
                  >
                    Criar convite
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

export type EditableConsultant = {
  id: string;
  name: string;
  email: string;
  plan: PlanId;
  status: SubStatus;
  role: Role;
  active: boolean;
  avatarId: string;
  voiceId: string;
  pendingInvite: boolean;
  consent: boolean;
};

export function EditConsultant({
  c,
  avatars,
  voices,
}: {
  c: EditableConsultant;
  avatars: { id: string; name: string }[];
  voices: { id: string; name: string; language: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(c);
  const [link, setLink] = useState<string | null>(null);
  const { pending, run } = useRun();
  return (
    <>
      <button type="button" className="btn btn-g btn-sm" onClick={() => setOpen(true)}>
        Editar
      </button>
      {open ? (
        <div className="ovl" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal form" role="dialog" aria-modal="true" aria-labelledby={`ec-${c.id}`}>
            <h3 id={`ec-${c.id}`}>{c.name}</h3>
            <p className="sub">{c.email}</p>
            <div className="g2" style={{ gap: 10 }}>
              <div>
                <label htmlFor={`p-${c.id}`}>Plano</label>
                <select id={`p-${c.id}`} className="inp" value={d.plan} onChange={(e) => setD({ ...d, plan: e.target.value as PlanId })}>
                  {PLAN_OPTS.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`s-${c.id}`}>Assinatura</label>
                <select id={`s-${c.id}`} className="inp" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as SubStatus })}>
                  {STATUS_OPTS.map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label>Avatar na HeyGen {c.consent ? "· consentimento registrado ✓" : "· aguardando consentimento do consultor"}</label>
            {avatars.length ? (
              <select className="inp" value={d.avatarId} onChange={(e) => setD({ ...d, avatarId: e.target.value })} aria-label="Avatar">
                <option value="">Sem avatar</option>
                {avatars.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            ) : (
              <input className="inp" placeholder="ID do avatar na HeyGen" value={d.avatarId} onChange={(e) => setD({ ...d, avatarId: e.target.value })} aria-label="ID do avatar" />
            )}
            {voices.length ? (
              <select className="inp" style={{ marginTop: 8 }} value={d.voiceId} onChange={(e) => setD({ ...d, voiceId: e.target.value })} aria-label="Voz">
                <option value="">Sem voz</option>
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} {v.language ? `(${v.language})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input className="inp" style={{ marginTop: 8 }} placeholder="ID da voz clonada na HeyGen" value={d.voiceId} onChange={(e) => setD({ ...d, voiceId: e.target.value })} aria-label="ID da voz" />
            )}
            <label className="check">
              <input type="checkbox" checked={d.role === "admin"} onChange={(e) => setD({ ...d, role: e.target.checked ? "admin" : "consultor" })} />
              Também é administrador da plataforma
            </label>
            <label className="check">
              <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} />
              Acesso liberado
            </label>
            {link ? (
              <div style={{ marginTop: 12 }}>
                <CopyField value={link} label="Link de acesso" />
              </div>
            ) : null}
            <div style={{ display: "flex", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => newInviteLinkAction(c.id), (r) => r.link && setLink(r.link))}>
                {c.pendingInvite ? "Novo link de convite" : "Link para redefinir senha"}
              </button>
              <span className="right" />
              <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-p btn-sm"
                disabled={pending}
                onClick={() => run(() => updateConsultantAction(c.id, d), (r) => r.ok && setOpen(false))}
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

export function DemoButtons({ seeded, demoMode }: { seeded: boolean; demoMode: boolean }) {
  const { pending, run } = useRun();
  return (
    <div className="row">
      {seeded ? (
        <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => removeDemoAction())}>
          Remover dados de demonstração
        </button>
      ) : demoMode ? (
        <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => seedDemoAction())}>
          {pending ? <span className="spin" style={{ borderColor: "var(--lav2)", borderTopColor: "var(--p)" }} /> : null}Carregar dados de demonstração
        </button>
      ) : null}
      <button type="button" className="btn btn-o btn-sm" disabled={pending} onClick={() => run(() => runTickAction())}>
        Rodar agendador agora
      </button>
    </div>
  );
}
