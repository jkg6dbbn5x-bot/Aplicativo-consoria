// Filtro de conformidade: bloqueia promessas que o Banco Central e as
// administradoras não permitem em anúncios de consórcio.
// Roda no navegador (aviso em tempo real) e no servidor (bloqueio de fato).

export type Rule = { pattern: RegExp; title: string; suggestion: string };
export type Violation = { title: string; suggestion: string; match: string };

export const RULES: Rule[] = [
  {
    pattern: /contempla[çc][ãa]o\s+(garantida|certa|assegurada)|garant(o|imos|ida|ido)\s+(a\s+|sua\s+)?contempla/i,
    title: "Promessa de contemplação garantida",
    suggestion: 'A contemplação depende de sorteio ou lance. Use: "contemplação por sorteio ou lance".',
  },
  {
    pattern:
      /(contemplad[oa]s?|contempla[çc][ãa]o(\s+garantida)?)\s+(em|no|na|logo\s+no)\s+(at[ée]\s+)?(\d+|primeir[oa]|um|uma|dois|tr[êe]s)\s*(dias?|m[eê]s(es)?|semanas?|parcelas?|assembleias?)/i,
    title: "Prazo de contemplação sem base",
    suggestion: 'Evite prometer prazo. Fale em "planejamento de médio prazo".',
  },
  {
    pattern: /aprova[çc][ãa]o\s+(imediata|na\s+hora)|cr[eé]dito\s+(imediato|na\s+hora|liberado\s+na\s+hora)|carta\s+na\s+hora|dinheiro\s+na\s+hora/i,
    title: "Promessa de crédito imediato",
    suggestion: "No consórcio não há crédito imediato garantido.",
  },
  {
    pattern: /(rentabilidade|lucro|retorno|rendimento)\s+garantid[oa]/i,
    title: "Promessa de retorno financeiro",
    suggestion: "Consórcio não é investimento com retorno garantido.",
  },
  {
    pattern: /sem\s+taxa(?!\s+de\s+juros)|taxa\s+zero|100\s*%\s*gr[aá]tis|zero\s+de\s+taxa/i,
    title: "Condição comercial não verificada",
    suggestion: "Toda cota tem taxa de administração. Informe só condições oficiais.",
  },
];

export function checkCompliance(text: string): Violation[] {
  const out: Violation[] = [];
  for (const r of RULES) {
    const m = r.pattern.exec(text ?? "");
    if (m) out.push({ title: r.title, suggestion: r.suggestion, match: m[0] });
  }
  return out;
}

export const isCompliant = (text: string) => checkCompliance(text).length === 0;

/** Exemplo usado no botão "Testar filtro de conformidade". */
export const NON_COMPLIANT_SAMPLE =
  "🚨 Contemplação garantida em 3 meses! Aprovação imediata e sem taxa. Chama no direct!";

/** Regras em texto, para o prompt da IA. */
export const RULES_FOR_PROMPT = RULES.map((r) => `- Nunca: ${r.title.toLowerCase()}. ${r.suggestion}`).join("\n");
