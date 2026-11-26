import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

// Um único pool por processo (em dev o hot reload recriaria conexões).
const g = globalThis as unknown as { __consoriaPg?: ReturnType<typeof postgres> };

const client =
  g.__consoriaPg ??
  postgres(env.databaseUrl, {
    max: Number(process.env.DB_POOL_MAX ?? 5),
    // Necessário para o "transaction pooler" do Supabase (pgbouncer).
    prepare: false,
    idle_timeout: 20,
  });

if (process.env.NODE_ENV !== "production") g.__consoriaPg = client;

export const db = drizzle(client, { schema });
export { schema };
