import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/crypto";
import { whatsappLink } from "@/lib/whatsapp";

describe("criptografia dos tokens", () => {
  it("criptografa e descriptografa", () => {
    const enc = encrypt("token-secreto-123");
    expect(enc).not.toContain("token-secreto");
    expect(decrypt(enc)).toBe("token-secreto-123");
  });
  it("detecta adulteração", () => {
    const enc = encrypt("abc");
    const parts = enc.split(".");
    parts[3] = Buffer.from("xyz").toString("base64url");
    expect(() => decrypt(parts.join("."))).toThrow();
  });
});

describe("link do WhatsApp", () => {
  it("adiciona o DDI 55 e a mensagem", () => {
    expect(whatsappLink("(19) 99999-0000", "Olá!")).toBe("https://wa.me/5519999990000?text=Ol%C3%A1!");
  });
  it("mantém número que já tem DDI", () => {
    expect(whatsappLink("+55 11 98888-7777")).toBe("https://wa.me/5511988887777");
  });
  it("sem número, sem link", () => {
    expect(whatsappLink("")).toBeNull();
  });
});
