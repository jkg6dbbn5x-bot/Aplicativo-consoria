import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { env } from "@/lib/env";
import { db } from "@/lib/db";
import { usageEvents, type Channel, type Format, type Tone } from "@/lib/db/schema";
import { checkCompliance } from "@/lib/compliance";
import {
  CHANNEL_LABEL,
  FORMAT_LABEL,
  TAGS,
  templateCaption,
  templateScript,
  templateSlides,
  type Profile,
} from "@/lib/content";
import { fmtDM, fmtWeekday } from "@/lib/dates";

// Conteúdo gerado pelo Claude. Sem ANTHROPIC_API_KEY (ou se a IA falhar),
// cada função devolve o modelo pronto do protótipo, para o app nunca travar.

export type Generated<T> = { value: T; source: "ia" | "modelo"; warning?: string };

export const aiEnabled = () => !!env.ai.apiKey;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.ai.apiKey, maxRetries: 2 }));

// US$ por milhão de tokens (entrada, saída), para o painel de custos.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-fable-5-2": [8, 40],
};

const SYSTEM = `Você escreve conteúdo de redes sociais para consultores de consórcio no Brasil. Cada consultor publica em nome próprio (Instagram, Facebook, TikTok e YouTube Shorts) para atrair pessoas que querem comprar imóvel, veículo, serviços ou construir patrimônio com consórcio.

Escreva em português do Brasil, em primeira pessoa (o consultor falando), com frases curtas e linguagem simples. Evite jargão financeiro sem explicação.

Regras obrigatórias (normas do Banco Central e das administradoras):
- Nunca prometa contemplação garantida nem prazo de contemplação. A contemplação acontece por sorteio ou lance nas assembleias.
- Nunca prometa crédito imediato, aprovação na hora ou carta na hora.
- Nunca prometa rentabilidade, lucro ou retorno garantido.
- Nunca diga "sem taxa", "taxa zero" ou condições comerciais não oficiais. Toda cota tem taxa de administração.
- Não cite administradoras nem marcas de terceiros.
- Não invente números (valores de parcela, taxas, prazos ou índices).

Tons:
- Educativo: explica um conceito de forma didática.
- Consultivo: orienta como especialista próximo e confiável.
- Comercial: convida para a ação com energia, sem exagero nem pressão.

Toda legenda termina com uma chamada para o WhatsApp do consultor e 4 a 6 hashtags relevantes, incluindo a da cidade quando houver.`;

class AiUnavailable extends Error {}

function describeError(e: unknown): string {
  if (e instanceof AiUnavailable) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "Chave da IA inválida";
  if (e instanceof Anthropic.RateLimitError) return "Limite de uso da IA atingido, tente em instantes";
  if (e instanceof Anthropic.BadRequestError) return "Pedido recusado pela IA";
  if (e instanceof Anthropic.APIConnectionError) return "Sem conexão com a IA";
  if (e instanceof Anthropic.APIError) return `IA indisponível (${e.status ?? "erro"})`;
  return "IA indisponível";
}

async function logUsage(userId: string | undefined, model: string, usage: Anthropic.Beta.BetaUsage) {
  const [pin, pout] = PRICES[model] ?? PRICES["claude-opus-5-5"];
  const inTok = usage.input_tokens ?? 0;
  const outTok = usage.output_tokens ?? 0;
  const write = usage.cache_creation_input_tokens ?? 0;
  const read = usage.cache_read_input_tokens ?? 0;
  const cost = (inTok * pin + write * pin * 1.25 + read * pin * 0.1 + outTok * pout) / 1_000_000;
  try {
    await db.insert(usageEvents).values({ userId: userId ?? null, kind: "ia_texto", units: inTok + outTok + write + read, costUsd: cost });
  } catch (e) {
    console.error("[ia] não registrou uso", e);
  }
}

async function ask<S extends z.ZodType>(schema: S, prompt: string, maxTokens: number, userId?: string): Promise<z.infer<S>> {
  const response = await getClient().beta.messages.parse({
    model: env.ai.model,
    max_tokens: maxTokens,
    // Se o modelo recusar por política, a própria API tenta o modelo reserva recomendado.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    output_config: { effort: env.ai.effort, format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content: prompt }],
  });
  await logUsage(userId, response.model, response.usage);
  if (response.stop_reason === "refusal") throw new AiUnavailable("A IA recusou este pedido");
  if (response.stop_reason === "max_tokens") throw new AiUnavailable("A resposta da IA ficou incompleta");
  if (!response.parsed_output) throw new AiUnavailable("A IA respondeu em formato inesperado");
  return response.parsed_output as z.infer<S>;
}

const profileBlock = (p: Profile) =>
  `Consultor: ${p.name}
Cidade: ${p.city || "não informada"}${p.uf ? `/${p.uf}` : ""}
WhatsApp: ${p.whatsapp || "não informado"}
Especialidade: ${p.specialty}
Hashtags base: ${TAGS[p.specialty]}`;

const compliant = (...texts: string[]) => texts.every((t) => checkCompliance(t).length === 0);

// ---------------------------------------------------------------------------
// Legenda + lâminas de um criativo
// ---------------------------------------------------------------------------
const CaptionSchema = z.object({
  caption: z.string().describe("Legenda completa, com quebras de linha, chamada para o WhatsApp e hashtags"),
  slides: z.array(z.string()).describe("Textos curtos das lâminas da arte (até 22 palavras cada)"),
});

export type CaptionResult = { caption: string; slides: string[] };

export async function generateCaption(
  p: Profile,
  topic: string,
  tone: Tone,
  format: Format,
  channel: Channel,
  userId?: string,
): Promise<Generated<CaptionResult>> {
  const fallback = () => ({ caption: templateCaption(topic, tone, p), slides: templateSlides(topic, p) });
  if (!aiEnabled()) return { value: fallback(), source: "modelo" };
  const slidesRule =
    format === "carrossel"
      ? "Crie 5 lâminas: a primeira é o título do carrossel, as três do meio trazem um ponto cada e a última é a chamada para o WhatsApp."
      : format === "stories"
        ? "Crie 2 lâminas: o título e uma frase de chamada."
        : "Crie 1 lâmina: o título da arte.";
  let feedback = "";
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const out = await ask(
        CaptionSchema,
        `${profileBlock(p)}

Tema: ${topic}
Formato: ${FORMAT_LABEL[format]} no ${CHANNEL_LABEL[channel]}
Tom: ${tone}

Escreva a legenda (entre 60 e 140 palavras) e os textos da arte. ${slidesRule}${feedback}`,
        4000,
        userId,
      );
      if (compliant(out.caption, ...out.slides)) return { value: out, source: "ia" };
      const v = checkCompliance([out.caption, ...out.slides].join("\n"));
      feedback = `\n\nA versão anterior foi bloqueada pelo filtro de conformidade (${v.map((x) => x.title).join("; ")}). Reescreva sem esses pontos.`;
    }
    return { value: fallback(), source: "modelo", warning: "A IA não passou no filtro de conformidade; usamos o modelo aprovado." };
  } catch (e) {
    console.error("[ia] legenda", e);
    return { value: fallback(), source: "modelo", warning: describeError(e) };
  }
}

// ---------------------------------------------------------------------------
// Roteiro de vídeo com avatar
// ---------------------------------------------------------------------------
const ScriptSchema = z.object({
  hook: z.string().describe("Frase de abertura para os primeiros 5 segundos"),
  points: z.array(z.string()).describe("Frases do conteúdo, uma por ponto"),
  call: z.string().describe("Chamada final para o WhatsApp"),
});

export function assembleScript(hook: string, points: string[], call: string, p: Profile): string {
  return [
    "[GANCHO · 0–5s]",
    hook,
    "",
    "[CONTEÚDO]",
    ...points,
    "",
    "[CHAMADA · últimos 5s]",
    call,
    "",
    `— ${p.name}, consultor de consórcio${p.city ? ` em ${p.city}` : ""}`,
  ].join("\n");
}

export async function generateScript(
  p: Profile,
  topic: string,
  durationS: number,
  tone: Tone,
  userId?: string,
): Promise<Generated<string>> {
  const fallback = () => templateScript(topic, durationS, tone, p);
  if (!aiEnabled()) return { value: fallback(), source: "modelo" };
  const words = Math.round(durationS * 2.4);
  try {
    const out = await ask(
      ScriptSchema,
      `${profileBlock(p)}

Escreva o roteiro de um vídeo vertical de ${durationS} segundos (cerca de ${words} palavras faladas no total) em que o avatar digital do consultor fala direto para a câmera.
Tema: ${topic}
Tom: ${tone}
Use ${durationS <= 30 ? 2 : durationS <= 45 ? 3 : 4} pontos no conteúdo. Frases naturais para serem faladas, sem emojis e sem hashtags.`,
      3000,
      userId,
    );
    const script = assembleScript(out.hook, out.points, out.call, p);
    if (compliant(script)) return { value: script, source: "ia" };
    return { value: fallback(), source: "modelo", warning: "O roteiro da IA não passou no filtro de conformidade; usamos o modelo aprovado." };
  } catch (e) {
    console.error("[ia] roteiro", e);
    return { value: fallback(), source: "modelo", warning: describeError(e) };
  }
}

// ---------------------------------------------------------------------------
// Planejamento de 30 dias
// ---------------------------------------------------------------------------
export type PlanSlotInput = { date: Date; format: Format; channel: Channel; topicHint: string };
export type PlanItem = { title: string; caption: string; slides: string[] };

const PlanSchema = z.object({
  items: z.array(
    z.object({
      index: z.number().int().describe("Número do item, igual ao da lista"),
      title: z.string().describe("Tema/título do conteúdo, até 60 caracteres"),
      caption: z.string().describe("Legenda completa para a rede indicada"),
      slides: z.array(z.string()).describe("Textos das lâminas da arte (vazio para vídeo)"),
    }),
  ),
});

export async function generatePlan(
  p: Profile,
  tone: Tone,
  slots: PlanSlotInput[],
  recentTopics: string[],
  userId?: string,
): Promise<Generated<PlanItem[]>> {
  const fallback = () =>
    slots.map((s) => ({
      title: s.topicHint,
      caption: templateCaption(s.topicHint, tone, p),
      slides: s.format === "video" ? [] : templateSlides(s.topicHint, p),
    }));
  if (!aiEnabled() || slots.length === 0) return { value: fallback(), source: "modelo" };
  const list = slots
    .map(
      (s, i) =>
        `${i + 1}. ${fmtWeekday(s.date)} ${fmtDM(s.date)} · ${FORMAT_LABEL[s.format]} no ${CHANNEL_LABEL[s.channel]} · sugestão de tema: ${s.topicHint}`,
    )
    .join("\n");
  try {
    const out = await ask(
      PlanSchema,
      `${profileBlock(p)}
Tom de comunicação: ${tone}

Monte o calendário de conteúdo dos próximos 30 dias. Para cada item da lista abaixo, defina um tema (pode melhorar a sugestão, sem repetir temas entre os itens${
        recentTopics.length ? ` e evitando os já usados: ${recentTopics.slice(0, 20).join("; ")}` : ""
      }), escreva a legenda (60 a 120 palavras) e os textos da arte.
Lâminas: carrossel = 5 (título, três pontos, chamada); post = 1 (título); stories = 2 (título e chamada); vídeo = nenhuma (o roteiro é feito depois).

${list}

Devolva um item para cada número, na mesma ordem.`,
      16000,
      userId,
    );
    const byIndex = new Map(out.items.map((it) => [it.index, it]));
    let replaced = 0;
    const value = slots.map((s, i) => {
      const it = byIndex.get(i + 1);
      const fb = fallback()[i];
      if (!it || !it.title.trim()) {
        replaced++;
        return fb;
      }
      const slides = s.format === "video" ? [] : it.slides.length ? it.slides : templateSlides(it.title, p);
      if (!compliant(it.caption, ...slides)) {
        replaced++;
        return { title: it.title, caption: templateCaption(it.title, tone, p), slides: templateSlides(it.title, p) };
      }
      return { title: it.title.trim(), caption: it.caption.trim(), slides };
    });
    return {
      value,
      source: "ia",
      warning: replaced ? `${replaced} conteúdo(s) usaram o modelo aprovado (filtro de conformidade).` : undefined,
    };
  } catch (e) {
    console.error("[ia] planejamento", e);
    return { value: fallback(), source: "modelo", warning: describeError(e) };
  }
}
