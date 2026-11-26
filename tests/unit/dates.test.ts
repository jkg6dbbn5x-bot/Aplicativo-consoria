import { describe, expect, it } from "vitest";
import { addDays, fromInputValue, localParts, toInputValue, zonedTime } from "@/lib/dates";

describe("datas no fuso de São Paulo", () => {
  it("12h em Brasília é 15h UTC", () => {
    expect(zonedTime(2026, 11, 20, 12).toISOString()).toBe("2026-11-20T15:00:00.000Z");
  });
  it("lê e escreve o campo datetime-local", () => {
    const d = fromInputValue("2026-12-01T19:30")!;
    expect(d.toISOString()).toBe("2026-12-01T22:30:00.000Z");
    expect(toInputValue(d)).toBe("2026-12-01T19:30");
  });
  it("rejeita valores inválidos", () => {
    expect(fromInputValue("amanhã")).toBeNull();
  });
  it("soma dias atravessando o mês", () => {
    expect(addDays({ y: 2026, m: 11, d: 29 }, 3)).toEqual({ y: 2026, m: 12, d: 2 });
  });
  it("23h de 25/11 em Brasília ainda é dia 25", () => {
    const p = localParts(new Date("2026-11-26T02:00:00Z"));
    expect([p.d, p.h]).toEqual([25, 23]);
  });
});
