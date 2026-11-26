// Tipos e utilidades comuns às integrações de redes sociais.
import type { Format } from "@/lib/db/schema";

/** O token da rede venceu ou foi revogado: o consultor precisa reconectar a conta. */
export class SocialAuthError extends Error {}
/** Falha passageira (rede lenta, vídeo ainda processando): vale tentar de novo depois. */
export class RetryableError extends Error {}

export type PublishInput = {
  format: Format;
  title: string;
  caption: string;
  imageUrls: string[];
  videoUrl?: string | null;
};

export type PublishResult = { externalId: string; url?: string };

export type Metrics = { reach: number; likes: number; comments: number };

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new RetryableError(`Não foi possível baixar o vídeo (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

export function form(params: Record<string, string | number | boolean | undefined>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
  return body;
}
