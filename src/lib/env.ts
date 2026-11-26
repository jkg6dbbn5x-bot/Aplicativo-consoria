// Leitura centralizada das variáveis de ambiente.
// Cada integração é ligada quando suas chaves existem; sem elas o app continua
// funcionando (com conteúdo de modelo ou simulação no modo demonstração).

const str = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== "" ? n : fallback;
};
const bool = (v: string | undefined) => v === "1" || v?.toLowerCase() === "true";

function parseFixedCosts(v: string | undefined): { label: string; usd: number }[] {
  return (v ?? "")
    .split(",")
    .map((part) => part.split(":"))
    .filter((p) => p.length === 2 && p[0].trim())
    .map(([label, usd]) => ({ label: label.trim(), usd: Number(usd) || 0 }));
}

export type Effort = "low" | "medium" | "high";

export const env = {
  appUrl: (str(process.env.APP_URL) ?? "http://localhost:3000").replace(/\/$/, ""),
  databaseUrl: str(process.env.DATABASE_URL) ?? "postgres://postgres@localhost:5432/consoria",
  cronSecret: str(process.env.CRON_SECRET),
  demoMode: bool(process.env.DEMO_MODE),
  timeZone: str(process.env.APP_TIMEZONE) ?? "America/Sao_Paulo",
  ai: {
    apiKey: str(process.env.ANTHROPIC_API_KEY),
    model: str(process.env.AI_MODEL) ?? "claude-opus-5-5",
    effort: ((str(process.env.AI_EFFORT) ?? "medium") as Effort),
  },
  heygen: {
    apiKey: str(process.env.HEYGEN_API_KEY),
    pricePerMinUsd: num(process.env.HEYGEN_PRICE_PER_MIN, 4),
    width: num(process.env.HEYGEN_WIDTH, 720),
    height: num(process.env.HEYGEN_HEIGHT, 1280),
  },
  meta: {
    appId: str(process.env.META_APP_ID),
    appSecret: str(process.env.META_APP_SECRET),
    graphVersion: str(process.env.META_GRAPH_VERSION) ?? "v23.0",
  },
  tiktok: {
    clientKey: str(process.env.TIKTOK_CLIENT_KEY),
    clientSecret: str(process.env.TIKTOK_CLIENT_SECRET),
    privacy: str(process.env.TIKTOK_PRIVACY) ?? "SELF_ONLY",
  },
  google: {
    clientId: str(process.env.GOOGLE_CLIENT_ID),
    clientSecret: str(process.env.GOOGLE_CLIENT_SECRET),
  },
  stripe: {
    secretKey: str(process.env.STRIPE_SECRET_KEY),
    webhookSecret: str(process.env.STRIPE_WEBHOOK_SECRET),
    prices: {
      essencial: str(process.env.STRIPE_PRICE_ESSENCIAL),
      profissional: str(process.env.STRIPE_PRICE_PROFISSIONAL),
      premium: str(process.env.STRIPE_PRICE_PREMIUM),
    },
  },
  email: {
    resendKey: str(process.env.RESEND_API_KEY),
    from: str(process.env.EMAIL_FROM) ?? "ConsorIA <nao-responda@example.com>",
  },
  costs: {
    usdBrl: num(process.env.USD_BRL, 5.5),
    fixedUsd: parseFixedCosts(process.env.FIXED_COSTS_USD ?? "Supabase:25,Hospedagem + filas:95"),
  },
};

const DEV_SECRET = "dev-only-secret-troque-em-producao-0123456789";

/** Segredo das sessões. Em produção é obrigatório. */
export function authSecret(): string {
  const s = str(process.env.AUTH_SECRET);
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET não está configurado. Defina a variável de ambiente antes de subir o app.");
  }
  return DEV_SECRET;
}

/** Chave usada para criptografar tokens das redes sociais. */
export function encryptionSecret(): string {
  return str(process.env.ENCRYPTION_KEY) ?? authSecret();
}

export function integrations() {
  return {
    ai: !!env.ai.apiKey,
    heygen: !!env.heygen.apiKey,
    meta: !!(env.meta.appId && env.meta.appSecret),
    tiktok: !!(env.tiktok.clientKey && env.tiktok.clientSecret),
    youtube: !!(env.google.clientId && env.google.clientSecret),
    stripe: !!(env.stripe.secretKey && env.stripe.webhookSecret),
    email: !!env.email.resendKey,
    cron: !!env.cronSecret,
  };
}
