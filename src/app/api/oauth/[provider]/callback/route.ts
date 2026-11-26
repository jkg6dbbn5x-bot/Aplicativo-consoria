import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { redirectUri, saveAccount, verifyState, type OAuthProvider } from "@/lib/social";
import { metaExchange } from "@/lib/social/meta";
import { tiktokExchange, tiktokUserName } from "@/lib/social/tiktok";
import { googleExchange, youtubeChannel } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

const back = (q: string) => NextResponse.redirect(`${env.appUrl}/app/redes?${q}`);

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const p = provider as OAuthProvider;
  const url = new URL(req.url);
  if (url.searchParams.get("error")) return back("erro=negado");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const user = await currentUser();
  const uid = await verifyState(state, p);
  if (!user || !code || !uid || uid !== user.id) return back("erro=estado");

  try {
    if (p === "meta") {
      const pages = await metaExchange(code, redirectUri(p));
      if (!pages.length) return back("erro=sem_pagina");
      const page = pages.find((x) => x.ig) ?? pages[0];
      const others = pages.map((x) => ({ id: x.id, name: x.name, ig: x.ig?.username ?? null }));
      await saveAccount(user.id, "facebook", { externalId: page.id, name: page.name, accessToken: page.token, meta: { pages: others } });
      if (page.ig) {
        await saveAccount(user.id, "instagram", {
          externalId: page.ig.id,
          name: `@${page.ig.username}`,
          accessToken: page.token,
          meta: { pageId: page.id },
        });
      }
    } else if (p === "tiktok") {
      const t = await tiktokExchange(code, redirectUri(p));
      const name = await tiktokUserName(t.accessToken).catch(() => "Conta TikTok");
      await saveAccount(user.id, "tiktok", {
        externalId: t.openId,
        name,
        accessToken: t.accessToken,
        refreshToken: t.refreshToken,
        expiresAt: t.expiresAt,
      });
    } else if (p === "google") {
      const t = await googleExchange(code, redirectUri(p));
      const ch = await youtubeChannel(t.accessToken);
      await saveAccount(user.id, "youtube", {
        externalId: ch.id,
        name: ch.title,
        accessToken: t.accessToken,
        refreshToken: t.refreshToken,
        expiresAt: t.expiresAt,
      });
    } else {
      return back("erro=falha");
    }
  } catch (e) {
    console.error("[oauth]", p, e);
    const msg = e instanceof Error ? e.message.slice(0, 120) : "erro";
    return back(`erro=falha&msg=${encodeURIComponent(msg)}`);
  }
  return back(`ok=${p}`);
}
