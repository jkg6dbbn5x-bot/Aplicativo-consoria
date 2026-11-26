/** Monta o link wa.me a partir do telefone digitado pelo consultor (assume Brasil, +55). */
export function whatsappLink(phone: string, text?: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length <= 11) digits = `55${digits}`;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${q}`;
}
