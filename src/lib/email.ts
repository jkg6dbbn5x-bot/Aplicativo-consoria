import "server-only";
import { env } from "@/lib/env";

/** Envia e-mail pela Resend. Sem RESEND_API_KEY, apenas registra no log e devolve false. */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!env.email.resendKey) {
    console.info(`[email] (não enviado, Resend não configurada) para=${to} assunto="${subject}"`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.email.resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.email.from, to: [to], subject, html }),
  });
  if (!res.ok) {
    console.error("[email] falha", res.status, await res.text().catch(() => ""));
    return false;
  }
  return true;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function inviteEmail(name: string, link: string): string {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#17151C">
  <h2 style="color:#7A3BB0">Bem-vindo à ConsorIA, ${esc(name.split(" ")[0])}!</h2>
  <p>Você foi convidado para a central digital do consultor: planejamento com IA, artes, vídeos com o seu avatar e publicação nas redes.</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#8E4CC6;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Criar minha senha</a></p>
  <p style="color:#8A8597;font-size:13px">O link vale por 7 dias. Se não esperava este convite, ignore esta mensagem.</p>
</div>`;
}
