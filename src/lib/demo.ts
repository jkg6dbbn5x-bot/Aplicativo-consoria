import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { campaigns, clicks, leads, posts, users, videos, type Channel, type Format, type User } from "@/lib/db/schema";
import { deleteSetting, getSetting, setSetting } from "@/lib/settings";
import { slugify } from "@/lib/auth";
import { addDays, today, zonedTime } from "@/lib/dates";
import { templateCaption, templateSlides } from "@/lib/content";
import { profileOf } from "@/lib/video";

// Dados de demonstração iguais aos do protótipo, para apresentar o app
// antes de ter consultores reais. Tudo o que é criado aqui fica registrado
// e pode ser removido com um clique no painel administrativo.

type Seeded = { users: string[]; posts: string[]; leads: string[]; videos: string[]; campaigns: string[]; clicks: string[] };

export const demoSeeded = async () => (await getSetting<Seeded>("demoSeed")) !== null;

const CONSULTANTS: { name: string; city: string; uf: string; plan: User["plan"]; used: number; status: User["subscriptionStatus"] }[] = [
  { name: "Ana Beatriz", city: "Curitiba", uf: "PR", plan: "premium", used: 11, status: "ativo" },
  { name: "Lucas Ferreira", city: "Joinville", uf: "SC", plan: "profissional", used: 8, status: "ativo" },
  { name: "Mariana Dias", city: "Londrina", uf: "PR", plan: "essencial", used: 0, status: "ativo" },
  { name: "Pedro Santos", city: "Sorocaba", uf: "SP", plan: "profissional", used: 3, status: "ativo" },
  { name: "Fernanda Luz", city: "Florianópolis", uf: "SC", plan: "premium", used: 14, status: "ativo" },
];

const POSTS: [number, string, Format, Channel, number][] = [
  // [dias a partir de hoje, tema, formato, canal, alcance]
  [-14, "Consórcio imobiliário em 3 passos", "carrossel", "instagram", 6100],
  [-12, "Lance embutido: o que é e quando usar", "video", "instagram", 12400],
  [-7, "O que dá para comprar com a carta de crédito", "post", "facebook", 3200],
  [-5, "3 mitos sobre a contemplação", "video", "tiktok", 9800],
  [-3, "Planejando o primeiro imóvel", "carrossel", "instagram", 4300],
  [1, "Taxa de administração sem mistério", "carrossel", "instagram", 0],
  [2, "3 mitos sobre a contemplação", "video", "instagram", 0],
  [4, "Consórcio ou financiamento? As diferenças", "post", "facebook", 0],
  [7, "Como escolher o valor da carta", "video", "tiktok", 0],
  [9, "Reforma com carta de crédito", "carrossel", "instagram", 0],
  [11, "Assembleia: como funciona o sorteio", "stories", "instagram", 0],
];

const LEADS: [string, string, string, "novo" | "contato" | "reuniao" | "proposta" | "fechado"][] = [
  ["Juliana Prado", "Imóvel · R$ 350 mil", "Instagram", "novo"],
  ["Marcos Teixeira", "Veículo · R$ 90 mil", "TikTok", "novo"],
  ["Patrícia Lima", "Imóvel · R$ 500 mil", "Reels", "contato"],
  ["André Souza", "Patrimônio · R$ 1 mi", "WhatsApp", "contato"],
  ["Camila Rocha", "Imóvel · R$ 280 mil", "Instagram", "reuniao"],
  ["Felipe Moraes", "Serviços · R$ 40 mil", "Facebook", "proposta"],
  ["Larissa Mendes", "Imóvel · R$ 420 mil", "Reels", "fechado"],
];

const CAMPAIGNS = [
  {
    title: "Planejamento imobiliário 2027",
    description: "5 posts + 2 vídeos · Imóveis",
    headline: "Seu imóvel em 2027 começa com planejamento",
    specialty: "Imóveis",
    approved: true,
    items: [
      { format: "carrossel" as Format, topic: "Seu imóvel em 2027 começa com planejamento", caption: "Aqui em {cidade}, muita gente começa o planejamento agora. Me chama no WhatsApp {whatsapp} que eu monto o seu. #consorcioimobiliario #planejamento", day: 1 },
      { format: "post" as Format, topic: "Consórcio ou financiamento em 2027?", caption: "Planejar a compra do imóvel em {cidade} começa com a escolha certa. Quer comparar as opções? Fale comigo: {whatsapp}. #consorcio #imovel", day: 3 },
      { format: "video" as Format, topic: "Como planejar o imóvel de 2027", caption: "Em menos de um minuto eu te mostro como começar. Me chama no WhatsApp {whatsapp}. #consorcioimobiliario", day: 5 },
    ],
  },
  {
    title: "Black November do consórcio",
    description: "3 posts + 1 vídeo · Todas as linhas",
    headline: "Novembro é mês de planejar a compra do ano",
    specialty: "Todas",
    approved: false,
    items: [
      { format: "post" as Format, topic: "Novembro é mês de planejar a compra do ano", caption: "Planejamento é o melhor desconto. Aqui em {cidade} eu te ajudo a montar o seu: {whatsapp}. #consorcio", day: 1 },
    ],
  },
  {
    title: "Carro novo planejado",
    description: "4 posts + 2 vídeos · Veículos",
    headline: "Troque de carro sem juros de financiamento",
    specialty: "Veículos",
    approved: false,
    items: [
      { format: "carrossel" as Format, topic: "Troque de carro sem juros de financiamento", caption: "Consórcio de veículos explicado em 3 passos. Fale comigo em {cidade}: {whatsapp}. #consorciodeveiculos", day: 2 },
    ],
  },
];

export async function seedDemo(admin: User) {
  if (await demoSeeded()) return;
  const seeded: Seeded = { users: [], posts: [], leads: [], videos: [], campaigns: [], clicks: [] };
  const now = new Date();
  const t = today(now);
  const profile = profileOf(admin);

  // Consultores de exemplo (sem senha: não conseguem entrar).
  for (const c of CONSULTANTS) {
    const [u] = await db
      .insert(users)
      .values({
        email: `${slugify(c.name)}@consoria.demo`,
        name: c.name,
        city: c.city,
        uf: c.uf,
        whatsapp: "(00) 90000-0000",
        plan: c.plan,
        subscriptionStatus: c.status,
        slug: slugify(c.name),
        avatarConsentAt: now,
      })
      .returning({ id: users.id });
    seeded.users.push(u.id);
    if (c.used) {
      const vs = await db
        .insert(videos)
        .values(Array.from({ length: c.used }, (_, i) => ({ userId: u.id, topic: `Vídeo ${i + 1}`, status: "pronto" as const, provider: "demo" as const })))
        .returning({ id: videos.id });
      seeded.videos.push(...vs.map((v) => v.id));
    }
  }

  // Vídeos e posts do próprio administrador.
  const [v1, v2] = await db
    .insert(videos)
    .values([
      { userId: admin.id, topic: "Lance embutido: o que é e quando usar", durationS: 45, status: "pronto" as const, provider: "demo" as const, createdAt: zonedTime(...ymd(addDays(t, -13)), 10) },
      { userId: admin.id, topic: "3 mitos sobre a contemplação", durationS: 30, status: "pronto" as const, provider: "demo" as const, createdAt: zonedTime(...ymd(addDays(t, -6)), 10) },
    ])
    .returning({ id: videos.id });
  seeded.videos.push(v1.id, v2.id);

  for (const [offset, title, format, channel, reach] of POSTS) {
    const d = addDays(t, offset);
    const when = zonedTime(d.y, d.m, d.d, format === "video" ? 19 : 12);
    const published = offset < 0;
    const [p] = await db
      .insert(posts)
      .values({
        userId: admin.id,
        title,
        format,
        channel,
        scheduledAt: when,
        status: published ? "publicado" : "agendado",
        caption: templateCaption(title, "Consultivo", profile),
        slides: format === "video" ? [] : templateSlides(title, profile),
        source: "plano",
        videoId: format === "video" ? (title.startsWith("Lance") ? v1.id : v2.id) : null,
        publishedAt: published ? when : null,
        externalId: published ? `demo-${offset}` : null,
        reach,
        likes: Math.round(reach * 0.06),
        comments: Math.round(reach * 0.004),
        metricsAt: published ? now : null,
      })
      .returning({ id: posts.id });
    seeded.posts.push(p.id);
  }
  const fd = addDays(t, -4);
  const [failed] = await db
    .insert(posts)
    .values({
      userId: admin.id,
      title: "Planejando o primeiro imóvel (Stories)",
      format: "stories",
      channel: "tiktok",
      scheduledAt: zonedTime(fd.y, fd.m, fd.d, 12),
      status: "falhou",
      error: "Falhou · reconectar conta do TikTok",
      caption: templateCaption("Planejando o primeiro imóvel", "Consultivo", profile),
      slides: templateSlides("Planejando o primeiro imóvel", profile),
      source: "plano",
    })
    .returning({ id: posts.id });
  seeded.posts.push(failed.id);

  // Leads do funil, espalhados pelo mês.
  for (const [i, [name, interest, source, stage]] of LEADS.entries()) {
    const d = addDays(t, -(i * 2 + 1));
    const [l] = await db
      .insert(leads)
      .values({ userId: admin.id, name, interest, source, stage, phone: "(00) 90000-0000", createdAt: zonedTime(d.y, d.m, d.d, 15) })
      .returning({ id: leads.id });
    seeded.leads.push(l.id);
  }

  // Cliques no WhatsApp dos últimos 30 dias.
  const srcs = ["instagram", "instagram", "reels", "tiktok", "facebook", "direto"];
  const clickRows = Array.from({ length: 186 }, (_, i) => {
    const d = addDays(t, -(i % 28));
    return { userId: admin.id, source: srcs[i % srcs.length], createdAt: zonedTime(d.y, d.m, d.d, 9 + (i % 12)) };
  });
  const cs = await db.insert(clicks).values(clickRows).returning({ id: clicks.id });
  seeded.clicks.push(...cs.map((c) => c.id));

  for (const c of CAMPAIGNS) {
    const [row] = await db.insert(campaigns).values({ ...c, createdBy: admin.id }).returning({ id: campaigns.id });
    seeded.campaigns.push(row.id);
  }

  await setSetting("demoSeed", seeded);
}

function ymd(d: { y: number; m: number; d: number }): [number, number, number] {
  return [d.y, d.m, d.d];
}

export async function removeDemo() {
  const s = await getSetting<Seeded>("demoSeed");
  if (!s) return;
  if (s.posts.length) await db.delete(posts).where(inArray(posts.id, s.posts));
  if (s.leads.length) await db.delete(leads).where(inArray(leads.id, s.leads));
  if (s.clicks.length) await db.delete(clicks).where(inArray(clicks.id, s.clicks));
  if (s.videos.length) await db.delete(videos).where(inArray(videos.id, s.videos));
  if (s.campaigns.length) await db.delete(campaigns).where(inArray(campaigns.id, s.campaigns));
  if (s.users.length) await db.delete(users).where(inArray(users.id, s.users));
  await deleteSetting("demoSeed");
}
