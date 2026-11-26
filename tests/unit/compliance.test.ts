import { describe, expect, it } from "vitest";
import { NON_COMPLIANT_SAMPLE, checkCompliance } from "@/lib/compliance";
import { SPECIALTIES, TEMAS, TONES, templateCaption, templateScript, templateSlides } from "@/lib/content";

const profile = { name: "Rafael Costa", city: "Campinas", uf: "SP", whatsapp: "(19) 99999-0000", specialty: "Imóveis" as const, igHandle: "@rafael" };

describe("filtro de conformidade", () => {
  it("bloqueia o exemplo de promessas proibidas", () => {
    const titles = checkCompliance(NON_COMPLIANT_SAMPLE).map((v) => v.title);
    expect(titles).toContain("Promessa de contemplação garantida");
    expect(titles).toContain("Prazo de contemplação sem base");
    expect(titles).toContain("Promessa de crédito imediato");
    expect(titles).toContain("Condição comercial não verificada");
  });

  it.each([
    ["Garantimos a contemplação no primeiro mês", "Promessa de contemplação garantida"],
    ["Fui contemplado em 2 meses!", "Prazo de contemplação sem base"],
    ["Carta de crédito na hora, sem burocracia", "Promessa de crédito imediato"],
    ["Rentabilidade garantida de 1% ao mês", "Promessa de retorno financeiro"],
    ["Taxa zero só nesta semana", "Condição comercial não verificada"],
  ])("bloqueia: %s", (text, title) => {
    expect(checkCompliance(text).map((v) => v.title)).toContain(title);
  });

  it.each([
    "Na hora de escolher o valor da carta, pense no seu orçamento.",
    "A contemplação acontece por sorteio ou lance, nas assembleias do grupo.",
    "Consórcio é compra planejada, sem taxa de juros de financiamento.",
  ])("permite texto correto: %s", (text) => {
    expect(checkCompliance(text)).toEqual([]);
  });

  it("todos os modelos prontos passam no filtro", () => {
    for (const specialty of SPECIALTIES) {
      const p = { ...profile, specialty };
      for (const topic of TEMAS[specialty]) {
        for (const tone of TONES) {
          expect(checkCompliance(templateCaption(topic, tone, p))).toEqual([]);
          expect(checkCompliance(templateScript(topic, 60, tone, p))).toEqual([]);
        }
        expect(checkCompliance(templateSlides(topic, p).join("\n"))).toEqual([]);
      }
    }
  });
});
