import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, users, type ArtStyle } from "@/lib/db/schema";

// Desenha a arte do post (capa e lâminas do carrossel) como JPEG.
// O endereço é público porque o Instagram/Facebook/TikTok baixam a imagem daqui.
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;
const THEMES: Record<ArtStyle, { bg: string; fg: string; ring: string }> = {
  lilas: { bg: "linear-gradient(135deg, #B46BD6 0%, #8E4CC6 100%)", fg: "#FFFFFF", ring: "rgba(255,255,255,0.12)" },
  noite: { bg: "linear-gradient(160deg, #1E1430 0%, #4B1F78 100%)", fg: "#FFFFFF", ring: "rgba(255,255,255,0.12)" },
  claro: { bg: "linear-gradient(160deg, #F3ECFA 0%, #E2CFF4 100%)", fg: "#17151C", ring: "rgba(166,95,208,0.15)" },
};

// As fontes cobrem o alfabeto latino; emojis e símbolos fora dele são removidos da arte.
const clean = (s: string) => s.replace(/[^\u0000-ÿıŒœ -⁯€™]/g, "").trim();

let fonts: { name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" }[] | null = null;
async function loadFonts() {
  if (fonts) return fonts;
  const dir = path.join(process.cwd(), "public", "fonts");
  const f = (file: string) => readFile(path.join(dir, file));
  fonts = [
    { name: "Outfit", data: await f("outfit-latin-600-normal.woff"), weight: 600, style: "normal" },
    { name: "Outfit", data: await f("outfit-latin-700-normal.woff"), weight: 700, style: "normal" },
    { name: "DM Sans", data: await f("dm-sans-latin-400-normal.woff"), weight: 400, style: "normal" },
    { name: "DM Sans", data: await f("dm-sans-latin-600-normal.woff"), weight: 600, style: "normal" },
  ];
  return fonts;
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("Não encontrado", { status: 404 });
  const [row] = await db
    .select({ post: posts, name: users.name, specialty: users.specialty })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.userId))
    .where(eq(posts.id, id))
    .limit(1);
  if (!row || row.post.format === "video") return new Response("Não encontrado", { status: 404 });
  const { post } = row;
  const url = new URL(req.url);
  const slides = post.slides.length ? post.slides : [post.title];
  const total = post.format === "carrossel" ? slides.length : 1;
  const idx = Math.min(Math.max(0, Number(url.searchParams.get("s") ?? 0) || 0), total - 1);
  const isCover = idx === 0;
  const isLast = total > 1 && idx === total - 1;
  const text = clean(isCover ? post.title || slides[0] : slides[idx]);
  const theme = THEMES[post.style] ?? THEMES.lilas;
  const stories = post.format === "stories";
  const width = 1080;
  const height = stories ? 1920 : 1350;
  const right = total > 1 && !isLast ? "Arraste »" : "Fale comigo no WhatsApp";

  const img = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: stories ? "180px 90px" : 90,
          backgroundImage: theme.bg,
          color: theme.fg,
          fontFamily: "DM Sans",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            right: -150,
            bottom: -150,
            width: 560,
            height: 560,
            borderRadius: 9999,
            border: `80px solid ${theme.ring}`,
            display: "flex",
          }}
        />
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 5, fontWeight: 600, opacity: 0.85 }}>
          {clean(`${row.specialty} · Consórcio`).toUpperCase()}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {!isCover && !isLast ? (
            <div style={{ display: "flex", fontFamily: "Outfit", fontSize: 130, fontWeight: 700, opacity: 0.35 }}>{String(idx).padStart(2, "0")}</div>
          ) : null}
          <div style={{ display: "flex", fontFamily: "Outfit", fontSize: isCover ? (text.length > 60 ? 78 : 96) : 66, fontWeight: 600, lineHeight: 1.12 }}>
            {text}
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 30, opacity: 0.92 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span>{clean(row.name)}</span>
            <span>Consultor de consórcio</span>
          </div>
          <span>{right}</span>
        </div>
      </div>
    ),
    { width, height, fonts: await loadFonts() },
  );
  const png = Buffer.from(await img.arrayBuffer());
  if (url.searchParams.get("fmt") === "png") {
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" } });
  }
  // O Instagram só aceita JPEG.
  const jpeg = await sharp(png).jpeg({ quality: 90 }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=300" } });
}
