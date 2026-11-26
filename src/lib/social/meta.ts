// Instagram (conta profissional) + Facebook (página), via Graph API da Meta.
// Fluxo: Login do Facebook -> token de longa duração -> páginas do usuário ->
// conta do Instagram ligada à página. O token da página publica nas duas redes.
import { env } from "@/lib/env";
import {
  RetryableError,
  SocialAuthError,
  form,
  sleep,
  type Metrics,
  type PublishInput,
  type PublishResult,
} from "./common";

export const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_insights",
  "business_management",
];

const graph = () => `https://graph.facebook.com/${env.meta.graphVersion}`;

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number; is_transient?: boolean } };

async function handle(res: Response): Promise<any> {
  const json = (await res.json().catch(() => ({}))) as GraphError & Record<string, any>;
  if (res.ok && !json.error) return json;
  const err = json.error ?? {};
  const msg = err.message ?? `Erro ${res.status} na Meta`;
  if (err.code === 190 || err.code === 102 || err.code === 10 || err.code === 200) throw new SocialAuthError(msg);
  if (err.is_transient || err.code === 2 || err.code === 4 || err.code === 17 || res.status >= 500) throw new RetryableError(msg);
  throw new Error(msg);
}

export const gget = (path: string, params: Record<string, string>) =>
  fetch(`${graph()}${path}?${new URLSearchParams(params)}`, { cache: "no-store" }).then(handle);

export const gpost = (path: string, params: Record<string, string | number | boolean | undefined>) =>
  fetch(`${graph()}${path}`, { method: "POST", body: form(params), cache: "no-store" }).then(handle);

export function metaAuthUrl(state: string, redirectUri: string): string {
  const q = new URLSearchParams({
    client_id: env.meta.appId ?? "",
    redirect_uri: redirectUri,
    state,
    response_type: "code",
    scope: META_SCOPES.join(","),
  });
  return `https://www.facebook.com/${env.meta.graphVersion}/dialog/oauth?${q}`;
}

export type MetaPage = { id: string; name: string; token: string; ig?: { id: string; username: string } };

export async function metaExchange(code: string, redirectUri: string): Promise<MetaPage[]> {
  const short = await gget("/oauth/access_token", {
    client_id: env.meta.appId ?? "",
    client_secret: env.meta.appSecret ?? "",
    redirect_uri: redirectUri,
    code,
  });
  const long = await gget("/oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: env.meta.appId ?? "",
    client_secret: env.meta.appSecret ?? "",
    fb_exchange_token: short.access_token,
  });
  // Tokens de página obtidos a partir de um token de longa duração não expiram.
  const pages = await gget("/me/accounts", {
    fields: "id,name,access_token,instagram_business_account{id,username}",
    limit: "50",
    access_token: long.access_token,
  });
  return ((pages.data ?? []) as any[]).map((p) => ({
    id: p.id,
    name: p.name,
    token: p.access_token,
    ig: p.instagram_business_account
      ? { id: p.instagram_business_account.id, username: p.instagram_business_account.username }
      : undefined,
  }));
}

/** Espera o contêiner de mídia do Instagram ficar pronto para publicar. */
async function waitContainer(id: string, token: string, timeoutMs: number) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const st = await gget(`/${id}`, { fields: "status_code", access_token: token });
    if (st.status_code === "FINISHED" || st.status_code === "PUBLISHED") return;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") throw new Error(`Instagram rejeitou a mídia (${st.status_code})`);
    await sleep(3000);
  }
  throw new RetryableError("O Instagram ainda está processando a mídia");
}

export async function publishInstagram(igUserId: string, token: string, input: PublishInput): Promise<PublishResult> {
  let creationId: string;
  if (input.format === "video") {
    if (!input.videoUrl) throw new Error("Vídeo sem arquivo para publicar");
    const c = await gpost(`/${igUserId}/media`, {
      media_type: "REELS",
      video_url: input.videoUrl,
      caption: input.caption,
      share_to_feed: true,
      access_token: token,
    });
    creationId = c.id;
    await waitContainer(creationId, token, 150_000);
  } else if (input.format === "carrossel" && input.imageUrls.length > 1) {
    const children: string[] = [];
    for (const url of input.imageUrls.slice(0, 10)) {
      const child = await gpost(`/${igUserId}/media`, { image_url: url, is_carousel_item: true, access_token: token });
      children.push(child.id);
    }
    for (const c of children) await waitContainer(c, token, 60_000);
    const c = await gpost(`/${igUserId}/media`, {
      media_type: "CAROUSEL",
      children: children.join(","),
      caption: input.caption,
      access_token: token,
    });
    creationId = c.id;
    await waitContainer(creationId, token, 60_000);
  } else if (input.format === "stories") {
    const c = await gpost(`/${igUserId}/media`, { image_url: input.imageUrls[0], media_type: "STORIES", access_token: token });
    creationId = c.id;
    await waitContainer(creationId, token, 60_000);
  } else {
    const c = await gpost(`/${igUserId}/media`, { image_url: input.imageUrls[0], caption: input.caption, access_token: token });
    creationId = c.id;
    await waitContainer(creationId, token, 60_000);
  }
  const pub = await gpost(`/${igUserId}/media_publish`, { creation_id: creationId, access_token: token });
  const info = await gget(`/${pub.id}`, { fields: "permalink", access_token: token }).catch(() => null);
  return { externalId: pub.id, url: info?.permalink };
}

export async function publishFacebook(pageId: string, token: string, input: PublishInput): Promise<PublishResult> {
  if (input.format === "video") {
    if (!input.videoUrl) throw new Error("Vídeo sem arquivo para publicar");
    const r = await gpost(`/${pageId}/videos`, { file_url: input.videoUrl, description: input.caption, access_token: token });
    return { externalId: r.id, url: `https://www.facebook.com/${r.id}` };
  }
  if (input.imageUrls.length > 1) {
    const ids: string[] = [];
    for (const url of input.imageUrls.slice(0, 10)) {
      const ph = await gpost(`/${pageId}/photos`, { url, published: false, access_token: token });
      ids.push(ph.id);
    }
    const params: Record<string, string> = { message: input.caption, access_token: token };
    ids.forEach((id, i) => (params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id })));
    const r = await gpost(`/${pageId}/feed`, params);
    return { externalId: r.id, url: `https://www.facebook.com/${r.id}` };
  }
  const r = await gpost(`/${pageId}/photos`, { url: input.imageUrls[0], caption: input.caption, access_token: token });
  const id = r.post_id ?? r.id;
  return { externalId: id, url: `https://www.facebook.com/${id}` };
}

export async function instagramMetrics(mediaId: string, token: string): Promise<Metrics | null> {
  const res = await gget(`/${mediaId}/insights`, { metric: "reach,likes,comments", access_token: token }).catch(() => null);
  if (!res?.data) return null;
  const val = (name: string) => {
    const m = (res.data as any[]).find((x) => x.name === name);
    return Number(m?.values?.[0]?.value ?? m?.total_value?.value ?? 0) || 0;
  };
  return { reach: val("reach"), likes: val("likes"), comments: val("comments") };
}
