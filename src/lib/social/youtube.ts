// YouTube Shorts via YouTube Data API v3 (OAuth do Google).
// Projetos do Google Cloud não verificados publicam como "privado" até a auditoria.
import { env } from "@/lib/env";
import { RetryableError, SocialAuthError, download, form, type PublishInput, type PublishResult } from "./common";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];

export function googleAuthUrl(state: string, redirectUri: string): string {
  const q = new URLSearchParams({
    client_id: env.google.clientId ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export type GoogleTokens = { accessToken: string; refreshToken?: string; expiresAt: Date };

async function tokenRequest(params: Record<string, string>): Promise<GoogleTokens> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ client_id: env.google.clientId, client_secret: env.google.clientSecret, ...params }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !json.access_token) throw new SocialAuthError(json.error_description ?? json.error ?? "Google recusou o token");
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + Number(json.expires_in ?? 3600) * 1000),
  };
}

export const googleExchange = (code: string, redirectUri: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });

export const googleRefresh = (refreshToken: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

export async function youtubeChannel(token: string): Promise<{ id: string; title: string }> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as any;
  const ch = json.items?.[0];
  if (!ch) throw new Error("Nenhum canal do YouTube encontrado nesta conta Google");
  return { id: ch.id, title: ch.snippet?.title ?? "Canal do YouTube" };
}

export async function publishYouTube(token: string, input: PublishInput): Promise<PublishResult> {
  if (input.format !== "video" || !input.videoUrl) throw new Error("O YouTube Shorts aceita apenas vídeos");
  const bytes = await download(input.videoUrl);
  const meta = {
    snippet: {
      title: `${input.title} #Shorts`.slice(0, 100),
      description: input.caption.slice(0, 4900),
      categoryId: "22",
      defaultLanguage: "pt-BR",
    },
    status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
  };
  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(bytes.length),
    },
    body: JSON.stringify(meta),
  });
  if (init.status === 401) throw new SocialAuthError("Acesso ao YouTube expirou");
  const location = init.headers.get("location");
  if (!init.ok || !location) throw new RetryableError(`YouTube recusou o envio (${init.status})`);
  const up = await fetch(location, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4", "Content-Length": String(bytes.length) },
    body: new Uint8Array(bytes),
  });
  const json = (await up.json().catch(() => ({}))) as any;
  if (!up.ok || !json.id) throw new RetryableError(json?.error?.message ?? `Falha no envio ao YouTube (${up.status})`);
  return { externalId: json.id, url: `https://youtube.com/shorts/${json.id}` };
}
