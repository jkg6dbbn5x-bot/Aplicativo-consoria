import { runTick } from "@/lib/jobs";
import { env } from "@/lib/env";

// Agendador. A Vercel Cron chama com "Authorization: Bearer <CRON_SECRET>" automaticamente;
// GitHub Actions e o docker-compose enviam o mesmo cabeçalho.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request): boolean {
  if (!env.cronSecret) return process.env.NODE_ENV !== "production";
  return req.headers.get("authorization") === `Bearer ${env.cronSecret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) {
    return Response.json({ ok: false, error: "não autorizado (confira CRON_SECRET)" }, { status: 401 });
  }
  const summary = await runTick();
  return Response.json({ ok: summary.erros.length === 0, ...summary });
}

export const GET = handle;
export const POST = handle;
