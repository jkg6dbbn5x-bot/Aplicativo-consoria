// Biblioteca de conteúdo: temas, rótulos, modelos prontos (usados quando a IA
// não está configurada ou falha) e a montagem do calendário de 30 dias.
import type { Channel, Format, Specialty, Strategy, Tone, ArtStyle } from "@/lib/db/schema";
import { addDays, weekdayOf, zonedTime, type LocalDate } from "@/lib/dates";

export const SPECIALTIES: Specialty[] = ["Imóveis", "Veículos", "Serviços", "Patrimônio"];
export const TONES: Tone[] = ["Educativo", "Consultivo", "Comercial"];
export const IMAGE_FORMATS: Format[] = ["carrossel", "post", "stories"];

export const FORMAT_LABEL: Record<Format, string> = {
  carrossel: "Carrossel",
  post: "Post",
  stories: "Stories",
  video: "Vídeo com avatar",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export const STYLE_LABEL: Record<ArtStyle, string> = { lilas: "Lilás", noite: "Noite", claro: "Claro" };

export const TEMAS: Record<Specialty, string[]> = {
  "Imóveis": [
    "Consórcio imobiliário em 3 passos",
    "Lance embutido: o que é e quando usar",
    "Consórcio ou financiamento? As diferenças",
    "O que dá para comprar com a carta de crédito",
    "Planejando o primeiro imóvel",
    "3 mitos sobre a contemplação",
    "Como escolher o valor da carta",
    "Taxa de administração sem mistério",
    "Consórcio para investir em imóveis",
    "Reforma com carta de crédito",
    "Quanto guardar por mês para o imóvel",
    "Assembleia: como funciona o sorteio",
  ],
  "Veículos": [
    "Carro novo sem juros de financiamento?",
    "Consórcio de veículos em 3 passos",
    "Lance livre x lance fixo",
    "Trocar de carro com planejamento",
    "Consórcio para frota da empresa",
    "Moto, carro ou caminhão: o que cabe",
  ],
  "Serviços": [
    "Consórcio de serviços: viagem, festa, estudo",
    "Como planejar a cirurgia ou tratamento",
    "Casamento planejado com carta de crédito",
    "Intercâmbio com consórcio",
  ],
  "Patrimônio": [
    "Consórcio como estratégia de patrimônio",
    "Alavancagem patrimonial explicada",
    "Diversificar com cartas de crédito",
    "Planejamento sucessório e consórcio",
  ],
};

export const TAGS: Record<Specialty, string> = {
  "Imóveis": "#consorcioimobiliario #casapropria #imovel #planejamentofinanceiro",
  "Veículos": "#consorciodeveiculos #carronovo #planejamento",
  "Serviços": "#consorciodeservicos #realizarsonhos #planejamento",
  "Patrimônio": "#patrimonio #investimento #alavancagempatrimonial",
};

export type Profile = {
  name: string;
  city: string;
  uf: string;
  whatsapp: string;
  specialty: Specialty;
  igHandle: string;
};

const cityTag = (city: string) =>
  city
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();

/** Legenda de modelo (sem IA), igual à do protótipo. */
export function templateCaption(topic: string, tone: Tone, p: Profile): string {
  const lower = topic.charAt(0).toLowerCase() + topic.slice(1);
  const open: Record<Tone, string> = {
    Educativo: `Você sabe como funciona ${lower}? Vou te explicar de um jeito simples. 👇`,
    Consultivo: `Muita gente me pergunta sobre isso aqui em ${p.city || "nossa cidade"}: ${lower}.`,
    Comercial: `Seu plano começa hoje. ${topic} — e como isso pode entrar no seu planejamento.`,
  };
  const whats = p.whatsapp ? ` ${p.whatsapp}` : "";
  const tag = p.city ? ` #${cityTag(p.city)}` : "";
  return [
    open[tone],
    "",
    "✔ O consórcio é uma forma de compra planejada, sem juros de financiamento — você paga uma taxa de administração.",
    "✔ A contemplação acontece por sorteio ou lance, nas assembleias do grupo.",
    "✔ Cada caso é um caso: o ideal é montar o plano junto com um consultor.",
    "",
    `📲 Quer simular o seu? Me chama no WhatsApp${whats}.`,
    "",
    `${TAGS[p.specialty]}${tag} #consorcio`,
  ].join("\n");
}

/** Textos das lâminas do carrossel (capa + 3 pontos + chamada). */
export function templateSlides(topic: string, p: Profile): string[] {
  return [
    topic,
    "Compra planejada: sem juros de financiamento, com taxa de administração diluída nas parcelas.",
    "A contemplação acontece por sorteio ou lance, nas assembleias mensais do grupo.",
    "Com a carta de crédito em mãos, você negocia como quem paga à vista.",
    `Quer simular o seu plano? Fale comigo no WhatsApp${p.whatsapp ? ` ${p.whatsapp}` : ""}.`,
  ];
}

const SCRIPT_POINTS = [
  "Primeiro: no consórcio você não paga juros de financiamento — paga uma taxa de administração diluída nas parcelas.",
  "Segundo: a contemplação acontece por sorteio ou por lance, todo mês, nas assembleias do grupo.",
  "Terceiro: com a carta de crédito em mãos, você negocia como se estivesse pagando à vista.",
  "Quarto: dá para usar o lance embutido, usando parte da própria carta para ofertar o lance.",
];

/** Roteiro de modelo para vídeo com avatar, igual ao do protótipo. */
export function templateScript(topic: string, durationS: number, tone: Tone, p: Profile): string {
  const pts = durationS <= 30 ? 2 : durationS <= 45 ? 3 : 4;
  const subject = topic.split(":")[0];
  const hook: Record<Tone, string> = {
    Educativo: `Você sabe o que é ${subject.charAt(0).toLowerCase() + subject.slice(1)}? Em ${durationS} segundos eu te explico.`,
    Consultivo: `Se você está pensando em ${p.specialty === "Imóveis" ? "conquistar um imóvel" : "fazer uma compra planejada"}, presta atenção nisso aqui.`,
    Comercial: "Quer sair do aluguel com planejamento? Olha só como o consórcio pode ajudar.",
  };
  return [
    "[GANCHO · 0–5s]",
    hook[tone],
    "",
    "[CONTEÚDO]",
    ...SCRIPT_POINTS.slice(0, pts),
    "",
    "[CHAMADA · últimos 5s]",
    "Quer simular o seu plano? Me chama no WhatsApp — o link está aqui embaixo.",
    "",
    `— ${p.name}, consultor de consórcio${p.city ? ` em ${p.city}` : ""}`,
  ].join("\n");
}

/** Texto que o avatar fala: sem marcações [..] nem a assinatura final. */
export function spokenText(script: string): string {
  return script
    .split("\n")
    .filter((l) => !/^\s*\[.*\]\s*$/.test(l) && !/^\s*—/.test(l))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Slot = { date: Date; format: Format; channel: Channel; hour: number };

const POST_DAYS: Record<number, number[]> = {
  2: [1, 3],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
};
const VIDEO_DAYS = [2, 4, 6];
const POST_FORMATS: Format[] = ["carrossel", "post", "stories"];

/** Escolhe o canal de cada conteúdo, priorizando as redes já conectadas. */
export function pickChannel(format: Format, k: number, connected: Channel[]): Channel {
  if (format === "stories") return "instagram";
  if (format === "video") {
    const pool = (["instagram", "tiktok", "youtube"] as Channel[]).filter((c) => connected.includes(c));
    const use = pool.length ? pool : (["instagram", "tiktok"] as Channel[]);
    return use[k % use.length];
  }
  const pool = (["instagram", "instagram", "facebook"] as Channel[]).filter((c) => connected.includes(c));
  const use = pool.length ? pool : (["instagram", "instagram", "facebook"] as Channel[]);
  return use[k % use.length];
}

/** Monta os horários dos próximos `days` dias a partir da estratégia (mesma regra do protótipo). */
export function planSlots(strategy: Strategy, start: LocalDate, connected: Channel[] = [], days = 30): Slot[] {
  const postDays = POST_DAYS[Math.min(5, Math.max(2, strategy.posts))] ?? POST_DAYS[3];
  const vidDays = VIDEO_DAYS.slice(0, Math.max(0, Math.min(3, strategy.videos)));
  const slots: Slot[] = [];
  let k = 0;
  let pk = 0;
  for (let i = 1; i <= days; i++) {
    const ld = addDays(start, i);
    const wd = weekdayOf(ld);
    if (postDays.includes(wd)) {
      const format = POST_FORMATS[pk++ % POST_FORMATS.length];
      slots.push({ date: zonedTime(ld.y, ld.m, ld.d, 12), format, channel: pickChannel(format, k++, connected), hour: 12 });
    }
    if (vidDays.includes(wd)) {
      slots.push({ date: zonedTime(ld.y, ld.m, ld.d, 19), format: "video", channel: pickChannel("video", k++, connected), hour: 19 });
    }
  }
  return slots;
}

/** Escolhe temas evitando os usados recentemente. */
export function pickTopics(specialty: Specialty, count: number, recent: string[] = []): string[] {
  const all = TEMAS[specialty];
  const fresh = all.filter((t) => !recent.includes(t));
  const ordered = [...fresh, ...all.filter((t) => recent.includes(t))];
  return Array.from({ length: count }, (_, i) => ordered[i % ordered.length]);
}

/** Substitui {nome}, {cidade}, {uf}, {whatsapp} nas campanhas centrais. */
export function personalize(text: string, p: Profile): string {
  return text
    .replaceAll("{nome}", p.name)
    .replaceAll("{cidade}", p.city)
    .replaceAll("{uf}", p.uf)
    .replaceAll("{whatsapp}", p.whatsapp);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}
