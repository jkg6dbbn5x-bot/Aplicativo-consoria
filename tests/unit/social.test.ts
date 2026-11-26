import { afterEach, describe, expect, it, vi } from "vitest";
import { publishInstagram } from "@/lib/social/meta";
import { publishTikTok } from "@/lib/social/tiktok";
import { SocialAuthError } from "@/lib/social/common";

type Call = { url: string; method: string; body: string; headers: Record<string, string> };

function mockFetch(handler: (c: Call) => unknown) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const c: Call = {
        url: String(url),
        method: init?.method ?? "GET",
        body: init?.body instanceof URLSearchParams ? init.body.toString() : typeof init?.body === "string" ? init.body : "",
        headers: (init?.headers as Record<string, string>) ?? {},
      };
      calls.push(c);
      const out = handler(c);
      if (out instanceof Response) return out;
      return new Response(JSON.stringify(out), { status: 200, headers: { "Content-Type": "application/json" } });
    }),
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("Instagram", () => {
  it("publica carrossel: lâminas, contêiner e publicação", async () => {
    let n = 0;
    const calls = mockFetch((c) => {
      if (c.url.includes("fields=status_code")) return { status_code: "FINISHED" };
      if (c.url.includes("fields=permalink")) return { permalink: "https://instagram.com/p/abc" };
      if (c.url.endsWith("/media_publish")) return { id: "MEDIA1" };
      if (c.url.endsWith("/media")) return { id: `C${++n}` };
      return {};
    });
    const r = await publishInstagram("IG1", "TOKEN", {
      format: "carrossel",
      title: "T",
      caption: "Legenda",
      imageUrls: ["https://app/a.jpg", "https://app/b.jpg"],
    });
    expect(r).toEqual({ externalId: "MEDIA1", url: "https://instagram.com/p/abc" });
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts[0].body).toContain("is_carousel_item=true");
    expect(posts[2].body).toContain("media_type=CAROUSEL");
    expect(posts[2].body).toContain("children=C1%2CC2");
    expect(posts[3].url).toContain("/IG1/media_publish");
  });

  it("token expirado vira SocialAuthError (pede reconexão)", async () => {
    mockFetch(() => new Response(JSON.stringify({ error: { message: "Session expired", code: 190 } }), { status: 400 }));
    await expect(publishInstagram("IG1", "T", { format: "post", title: "x", caption: "y", imageUrls: ["u"] })).rejects.toBeInstanceOf(SocialAuthError);
  });
});

describe("TikTok", () => {
  it("envia o vídeo em um pedaço com Content-Range e confere a publicação", async () => {
    const video = new Uint8Array(1024);
    const calls = mockFetch((c) => {
      if (c.url.includes("creator_info")) return { data: { privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"] }, error: { code: "ok" } };
      if (c.url.includes("/video/init/")) return { data: { publish_id: "P1", upload_url: "https://upload.tiktok/x" }, error: { code: "ok" } };
      if (c.url === "https://cdn/video.mp4") return new Response(video, { status: 200 });
      if (c.url === "https://upload.tiktok/x") return new Response("", { status: 201 });
      if (c.url.includes("status/fetch")) return { data: { status: "PUBLISH_COMPLETE", publicaly_available_post_id: [777] }, error: { code: "ok" } };
      return {};
    });
    const r = await publishTikTok("TOKEN", { format: "video", title: "T", caption: "Legenda", imageUrls: [], videoUrl: "https://cdn/video.mp4" });
    expect(r.externalId).toBe("777");
    const init = JSON.parse(calls.find((c) => c.url.includes("/video/init/"))!.body);
    expect(init.source_info).toEqual({ source: "FILE_UPLOAD", video_size: 1024, chunk_size: 1024, total_chunk_count: 1 });
    expect(init.post_info.privacy_level).toBe("SELF_ONLY");
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.headers["Content-Range"]).toBe("bytes 0-1023/1024");
  });
});
