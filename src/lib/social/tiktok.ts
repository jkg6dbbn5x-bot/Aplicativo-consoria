// TikTok via Content Posting API. Antes da auditoria do app, o TikTok só
// aceita publicações privadas (SELF_ONLY) — ajuste TIKTOK_PRIVACY depois.
import { env } from "@/lib/env";
import {
  RetryableError,
  SocialAuthError,
  download,
  form,
  sleep,
  type PublishInput,
  type PublishResult,
} from "./common";

const API = "https://open.tiktokapis.com";
export const TIKTOK_SCOPES = ["user.info.basic", "video.publish"];

export function tiktokAuthUrl(state: string, redirectUri: string): string {
  const q = new URLSearchParams({
    client_key: env.tiktok.clientKey ?? "",
    scope: TIKTOK_SCOPES.join(","),
    response_type: "code",
    redirect_uri: redirectUri,
    state,
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
}

export type TikTokTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  openId: string;
};

async function tokenRequest(params: Record<string, string>): Promise<TikTokTokens> {
  const res = await fetch(`${API}/v2/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ client_key: env.tiktok.clientKey, client_secret: env.tiktok.clientSecret, ...params }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || json.error || !json.access_token) {
    throw new SocialAuthError(json.error_description ?? json.error ?? `TikTok recusou o token (${res.status})`);
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(Date.now() + Number(json.expires_in ?? 86400) * 1000),
    openId: json.open_id,
  };
}

export const tiktokExchange = (code: string, redirectUri: string) =>
  tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri });

export const tiktokRefresh = (refreshToken: string) =>
  tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

async function tt(path: string, token: string, body: unknown): Promise<any> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as any;
  const code = json?.error?.code;
  if (res.ok && (!code || code === "ok")) return json.data ?? {};
  const msg = json?.error?.message || `Erro ${res.status} no TikTok`;
  if (code === "access_token_invalid" || code === "scope_not_authorized" || res.status === 401) throw new SocialAuthError(msg);
  if (code === "rate_limit_exceeded" || res.status >= 500) throw new RetryableError(msg);
  throw new Error(msg);
}

export async function tiktokUserName(token: string): Promise<string> {
  const res = await fetch(`${API}/v2/user/info/?fields=open_id,display_name`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as any;
  return json?.data?.user?.display_name ?? "Conta TikTok";
}

const MB = 1024 * 1024;

export async function publishTikTok(token: string, input: PublishInput): Promise<PublishResult> {
  const creator = await tt("/v2/post/publish/creator_info/query/", token, {});
  const options: string[] = creator.privacy_level_options ?? [];
  const privacy = options.includes(env.tiktok.privacy) ? env.tiktok.privacy : options.includes("SELF_ONLY") ? "SELF_ONLY" : options[0] ?? "SELF_ONLY";

  if (input.format !== "video") {
    // Fotos: o TikTok baixa as imagens do nosso domínio (precisa estar verificado no portal do TikTok).
    const init = await tt("/v2/post/publish/content/init/", token, {
      post_info: {
        title: input.title.slice(0, 90),
        description: input.caption.slice(0, 4000),
        privacy_level: privacy,
        disable_comment: false,
        auto_add_music: true,
      },
      source_info: { source: "PULL_FROM_URL", photo_cover_index: 0, photo_images: input.imageUrls.slice(0, 35) },
      post_mode: "DIRECT_POST",
      media_type: "PHOTO",
    });
    return { externalId: String(init.publish_id) };
  }

  if (!input.videoUrl) throw new Error("Vídeo sem arquivo para publicar");
  const bytes = await download(input.videoUrl);
  const size = bytes.length;
  // Até 64 MB vai em um pedaço; acima disso, pedaços de 10 MB (o último leva o resto).
  const chunk = size <= 64 * MB ? size : 10 * MB;
  const count = size <= 64 * MB ? 1 : Math.floor(size / chunk);
  const init = await tt("/v2/post/publish/video/init/", token, {
    post_info: {
      title: input.caption.slice(0, 2200),
      privacy_level: privacy,
      disable_comment: false,
      disable_duet: false,
      disable_stitch: false,
    },
    source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunk, total_chunk_count: count },
  });
  for (let i = 0; i < count; i++) {
    const start = i * chunk;
    const end = i === count - 1 ? size - 1 : start + chunk - 1;
    const part = bytes.subarray(start, end + 1);
    const up = await fetch(init.upload_url, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(part.length),
        "Content-Range": `bytes ${start}-${end}/${size}`,
      },
      body: new Uint8Array(part),
    });
    if (!up.ok && up.status !== 206) throw new RetryableError(`Falha no envio do vídeo ao TikTok (${up.status})`);
  }
  const publishId = String(init.publish_id);
  for (let i = 0; i < 10; i++) {
    const st = await tt("/v2/post/publish/status/fetch/", token, { publish_id: publishId });
    if (st.status === "PUBLISH_COMPLETE") {
      const postId = st.publicaly_available_post_id?.[0];
      return { externalId: postId ? String(postId) : publishId };
    }
    if (st.status === "FAILED") throw new Error(`TikTok recusou o vídeo: ${st.fail_reason ?? "motivo não informado"}`);
    await sleep(3000);
  }
  // O TikTok continua processando por conta própria; consideramos enviado.
  return { externalId: publishId };
}
