import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { integrations } from "@/lib/env";

export const dynamic = "force-dynamic";

// Usado pelo Docker, pelo monitoramento e pelo passo de verificação do deploy.
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: true, integrations: integrations() });
  } catch (e) {
    return Response.json({ ok: false, db: false, error: e instanceof Error ? e.message : String(e) }, { status: 503 });
  }
}
