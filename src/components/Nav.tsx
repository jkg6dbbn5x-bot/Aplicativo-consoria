"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";
import { logoutAction } from "@/app/actions/auth";

type Item = { href: string; label: string; icon: IconName; badge?: number };
type Section = { title: string; items: Item[] };

function sections(isAdmin: boolean, newLeads: number): Section[] {
  const s: Section[] = [
    {
      title: "Marketing",
      items: [
        { href: "/app", label: "Início", icon: "home" },
        { href: "/app/planejamento", label: "Planejamento IA", icon: "plan" },
        { href: "/app/criativos", label: "Gerador de criativos", icon: "cre" },
        { href: "/app/video", label: "Estúdio de vídeo", icon: "vid" },
        { href: "/app/calendario", label: "Calendário", icon: "cal" },
        { href: "/app/redes", label: "Redes sociais", icon: "net" },
        { href: "/app/campanhas", label: "Biblioteca de campanhas", icon: "lib" },
      ],
    },
    {
      title: "Vendas",
      items: [
        { href: "/app/leads", label: "Leads e funil", icon: "lead", badge: newLeads },
        { href: "/app/relatorios", label: "Relatórios", icon: "rep" },
      ],
    },
  ];
  if (isAdmin) s.push({ title: "Gestão", items: [{ href: "/app/admin", label: "Painel administrativo", icon: "adm" }] });
  return s;
}

const isOn = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

export function Sidebar(props: { name: string; place: string; initials: string; isAdmin: boolean; newLeads: number }) {
  const path = usePathname();
  return (
    <aside className="side">
      <div className="brand">
        <Link href="/app">
          <Image src="/logo.png" alt="ConsorIA" width={107} height={30} priority />
        </Link>
      </div>
      <nav>
        {sections(props.isAdmin, props.newLeads).map((sec) => (
          <div key={sec.title}>
            <div className="sec">{sec.title}</div>
            {sec.items.map((it) => (
              <Link key={it.href} href={it.href} className={`nav-i ${isOn(path, it.href) ? "on" : ""}`}>
                <Icon name={it.icon} />
                <span>{it.label}</span>
                {it.badge ? <span className="cnt">{it.badge}</span> : null}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="foot">
        <Link href="/app/perfil" className="user" title="Meu perfil e assinatura">
          <div className="av">{props.initials}</div>
          <div>
            <b>{props.name}</b>
            <small>{props.place}</small>
          </div>
        </Link>
        <form action={logoutAction}>
          <button className="logout" type="submit">
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}

export function MobileNav({ isAdmin, newLeads }: { isAdmin: boolean; newLeads: number }) {
  const path = usePathname();
  const items = sections(isAdmin, newLeads).flatMap((s) => s.items);
  return (
    <div className="mobile-nav">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={isOn(path, it.href) ? "on" : ""}>
          {it.label}
        </Link>
      ))}
      <Link href="/app/perfil" className={path.startsWith("/app/perfil") ? "on" : ""}>
        Meu perfil
      </Link>
    </div>
  );
}
