import Image from "next/image";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { initials } from "@/lib/content";
import { publicLeadAction } from "@/app/actions/leads";

export const dynamic = "force-dynamic";

const GOALS = ["Imóvel", "Veículo", "Serviços", "Patrimônio"];
const VALUES = ["Até R$ 100 mil", "R$ 100 a 300 mil", "R$ 300 a 600 mil", "Acima de R$ 600 mil"];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [u] = await db.select({ name: users.name, city: users.city }).from(users).where(eq(users.slug, slug)).limit(1);
  return { title: u ? `Simule seu consórcio com ${u.name}` : "Consultor não encontrado" };
}

export default async function Captura({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ o?: string; erro?: string; enviado?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const [u] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
  if (!u || !u.active) notFound();
  const action = publicLeadAction.bind(null, slug);
  const origin = (sp.o ?? "").slice(0, 30);
  return (
    <div className="pub">
      <div className="box">
        <div className="hero">
          <div className="ring" />
          <div className="av">{initials(u.name)}</div>
          <h1>Simule seu consórcio</h1>
          <p>
            {u.name} · consultor de consórcio{u.city ? ` em ${u.city}${u.uf ? `/${u.uf}` : ""}` : ""}. Deixe seu contato e eu monto um plano
            sob medida, sem compromisso.
          </p>
        </div>
        <div className="card mt">
          {sp.enviado ? <div className="alert ok">Recebido! Em breve entro em contato pelo WhatsApp.</div> : null}
          {sp.erro ? <div className="alert bad">Confira seu nome e o WhatsApp com DDD.</div> : null}
          <form action={action} className="form">
            <input type="hidden" name="origin" value={origin} />
            <input type="text" name="site" tabIndex={-1} autoComplete="off" style={{ display: "none" }} aria-hidden="true" />
            <label htmlFor="name">Seu nome</label>
            <input className="inp" id="name" name="name" required maxLength={80} />
            <label htmlFor="phone">WhatsApp com DDD</label>
            <input className="inp" id="phone" name="phone" type="tel" inputMode="tel" placeholder="(19) 99999-0000" required />
            <label htmlFor="goal">O que você quer conquistar?</label>
            <select className="inp" id="goal" name="goal" defaultValue={u.specialty === "Veículos" ? "Veículo" : u.specialty === "Imóveis" ? "Imóvel" : u.specialty}>
              {GOALS.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <label htmlFor="value">Valor aproximado</label>
            <select className="inp" id="value" name="value" defaultValue={VALUES[1]}>
              {VALUES.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button className="btn btn-p" type="submit" style={{ width: "100%", justifyContent: "center", marginTop: 20 }}>
              📲 Quero simular no WhatsApp
            </button>
            <p className="note" style={{ textAlign: "center" }}>
              Seus dados são usados só para este contato. Consórcio não tem contemplação garantida: ela acontece por sorteio ou lance.
            </p>
          </form>
        </div>
        <div className="foot">
          <Image src="/logo.png" alt="ConsorIA" width={78} height={22} /> · <a href="/privacidade">Privacidade</a>
        </div>
      </div>
    </div>
  );
}
