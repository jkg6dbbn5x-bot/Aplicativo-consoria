import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Na imagem Docker (STANDALONE=1) gera um servidor enxuto; na Vercel e no dev não é usado.
  output: process.env.STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  // As fontes das artes são lidas do disco pela rota que desenha as imagens.
  outputFileTracingIncludes: {
    "/api/art/[id]": ["./public/fonts/**"],
  },
};

export default nextConfig;
