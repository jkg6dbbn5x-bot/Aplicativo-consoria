import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { env, integrations } from "@/lib/env";
import { redirectUri, signState, type OAuthProvider } from "@/lib/social";
import { metaAuthUrl } from "@/lib/social/meta";
import { tiktokAuthUrl } from "@/lib/social/tiktok";
import { googleAuthUrl } from "@/lib/social/youtube";

export const dynamic = "force-dynamic";

const PROVIDERS: OAuthProvider[] = ["meta", "tiktok", "google"];

export async function GET(_req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${env.appUrl}/login`);
  if (!PROVIDERS.includes(provider as OAuthProvider)) return NextResponse.redirect(`${env.appUrl}/app/redes?erro=falha`);
  const p = provider as OAuthProvider;
  const ok = integrations();
  if ((p === "meta" && !ok.meta) || (p === "tiktok" && !ok.tiktok) || (p === "google" && !ok.youtube)) {
    return NextResponse.redirect(`${env.appUrl}/app/redes?erro=falha&msg=integra%C3%A7%C3%A3o%20n%C3%A3o%20configurada`);
  }
  const state = await signState(user.id, p);
  const url =
    p === "meta" ? metaAuthUrl(state, redirectUri(p)) : p === "tiktok" ? tiktokAuthUrl(state, redirectUri(p)) : googleAuthUrl(state, redirectUri(p));
  return NextResponse.redirect(url);
}
