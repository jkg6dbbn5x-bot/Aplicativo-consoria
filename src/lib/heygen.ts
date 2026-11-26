import "server-only";
import { env } from "@/lib/env";

// Cliente mínimo da API da HeyGen (vídeos com o avatar e a voz do consultor).
// Docs: https://docs.heygen.com — v2/video/generate e v1/video_status.get

const BASE = "https://api.heygen.com";

type HeygenJson = { error?: { message?: string; code?: string } | string | null; message?: string; data?: any };

async function call(path: string, init?: RequestInit): Promise<any> {
  if (!env.heygen.apiKey) throw new Error("HEYGEN_API_KEY não configurada");
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      "X-Api-Key": env.heygen.apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as HeygenJson;
  const err = typeof json.error === "string" ? json.error : json.error?.message;
  if (!res.ok || err) throw new Error(`HeyGen ${res.status}: ${err ?? json.message ?? res.statusText}`);
  return json.data;
}

export async function createHeygenVideo(opts: {
  avatarId: string;
  voiceId: string;
  text: string;
  title: string;
}): Promise<string> {
  const data = await call("/v2/video/generate", {
    method: "POST",
    body: JSON.stringify({
      title: opts.title.slice(0, 100),
      caption: true,
      dimension: { width: env.heygen.width, height: env.heygen.height },
      video_inputs: [
        {
          character: { type: "avatar", avatar_id: opts.avatarId, avatar_style: "normal" },
          voice: { type: "text", input_text: opts.text.slice(0, 4900), voice_id: opts.voiceId },
        },
      ],
    }),
  });
  if (!data?.video_id) throw new Error("HeyGen não devolveu o id do vídeo");
  return String(data.video_id);
}

export type HeygenStatus = {
  status: "pending" | "waiting" | "processing" | "completed" | "failed";
  videoUrl?: string;
  thumbnailUrl?: string;
  duration?: number;
  error?: string;
};

export async function getHeygenStatus(videoId: string): Promise<HeygenStatus> {
  const data = await call(`/v1/video_status.get?video_id=${encodeURIComponent(videoId)}`);
  const error = data?.error ? data.error.message ?? data.error.detail ?? JSON.stringify(data.error) : undefined;
  return {
    status: data?.status ?? "processing",
    // A URL com legenda embutida é a melhor para Reels/Shorts; a comum fica de reserva.
    videoUrl: data?.video_url_caption ?? data?.video_url ?? undefined,
    thumbnailUrl: data?.thumbnail_url ?? undefined,
    duration: typeof data?.duration === "number" ? data.duration : undefined,
    error,
  };
}

export async function listHeygenAvatars(): Promise<{ id: string; name: string }[]> {
  const data = await call("/v2/avatars");
  const avatars = (data?.avatars ?? []) as { avatar_id: string; avatar_name: string }[];
  return avatars.map((a) => ({ id: a.avatar_id, name: a.avatar_name }));
}

export async function listHeygenVoices(): Promise<{ id: string; name: string; language: string }[]> {
  const data = await call("/v2/voices");
  const voices = (data?.voices ?? []) as { voice_id: string; name: string; language: string }[];
  return voices
    .map((v) => ({ id: v.voice_id, name: v.name, language: v.language ?? "" }))
    .sort((a, b) => Number(/portug/i.test(b.language)) - Number(/portug/i.test(a.language)));
}
