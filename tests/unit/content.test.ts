import { describe, expect, it } from "vitest";
import { initials, personalize, pickChannel, planSlots, spokenText, templateScript } from "@/lib/content";
import { localParts } from "@/lib/dates";

const profile = { name: "Ana Beatriz", city: "Curitiba", uf: "PR", whatsapp: "(41) 98888-0000", specialty: "Imóveis" as const, igHandle: "" };

describe("planejamento de 30 dias", () => {
  const slots = planSlots({ posts: 3, videos: 2, tone: "Consultivo" }, { y: 2026, m: 11, d: 25 });

  it("gera cerca de (posts + vídeos) × 4 conteúdos", () => {
    expect(slots.length).toBeGreaterThanOrEqual(19);
    expect(slots.length).toBeLessThanOrEqual(23);
  });

  it("posts saem seg/qua/sex às 12h e vídeos ter/qui às 19h (horário de Brasília)", () => {
    for (const s of slots) {
      const p = localParts(s.date);
      if (s.format === "video") {
        expect([2, 4]).toContain(p.wd);
        expect(p.h).toBe(19);
      } else {
        expect([1, 3, 5]).toContain(p.wd);
        expect(p.h).toBe(12);
      }
    }
  });

  it("começa no dia seguinte e cobre 30 dias", () => {
    const first = localParts(slots[0].date);
    expect(first.y * 10000 + first.m * 100 + first.d).toBeGreaterThan(20261125);
    const last = slots[slots.length - 1].date.getTime();
    expect(last - slots[0].date.getTime()).toBeLessThan(31 * 86400_000);
  });

  it("sem vídeos no plano quando a estratégia não tem vídeos", () => {
    const s = planSlots({ posts: 5, videos: 0, tone: "Educativo" }, { y: 2026, m: 11, d: 25 });
    expect(s.every((x) => x.format !== "video")).toBe(true);
  });
});

describe("canais", () => {
  it("stories vão sempre para o Instagram", () => {
    expect(pickChannel("stories", 3, ["facebook"])).toBe("instagram");
  });
  it("vídeos só vão para redes conectadas", () => {
    for (let k = 0; k < 6; k++) expect(["tiktok", "youtube"]).toContain(pickChannel("video", k, ["tiktok", "youtube", "facebook"]));
  });
  it("artes nunca vão para o YouTube", () => {
    for (let k = 0; k < 6; k++) expect(pickChannel("carrossel", k, ["youtube"])).not.toBe("youtube");
  });
});

describe("roteiros e personalização", () => {
  it("o texto falado não inclui marcações nem assinatura", () => {
    const script = templateScript("Lance embutido: o que é e quando usar", 45, "Consultivo", profile);
    const spoken = spokenText(script);
    expect(spoken).not.toMatch(/\[|\]|—\s*Ana/);
    expect(spoken).toContain("Terceiro");
    expect(spoken).not.toContain("Quarto");
  });
  it("30s tem 2 pontos e 60s tem 4", () => {
    expect(templateScript("X", 30, "Educativo", profile)).not.toContain("Terceiro");
    expect(templateScript("X", 60, "Educativo", profile)).toContain("Quarto");
  });
  it("substitui {nome}, {cidade} e {whatsapp}", () => {
    expect(personalize("Aqui em {cidade}, fale com {nome}: {whatsapp}", profile)).toBe("Aqui em Curitiba, fale com Ana Beatriz: (41) 98888-0000");
  });
  it("iniciais", () => {
    expect(initials("Rafael da Costa")).toBe("RC");
    expect(initials("Ana")).toBe("A");
  });
});
