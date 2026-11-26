// Aplica as migrações do banco (pasta drizzle/). Rode antes de cada deploy:
//   DATABASE_URL=... npm run db:migrate
// No Supabase, prefira a conexão direta ou "session pooler" em DIRECT_URL.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) {
  // Builds de pré-visualização sem banco seguem sem migrar; em produção a variável é obrigatória.
  const msg = "DATABASE_URL (ou DIRECT_URL) não definida: migrações não aplicadas.";
  if (process.env.REQUIRE_MIGRATIONS === "1") {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
  console.warn(`⚠ ${msg}`);
  process.exit(0);
}
const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  console.log("✓ Migrações aplicadas");
} catch (e) {
  console.error("✗ Falha ao migrar:", e);
  process.exitCode = 1;
} finally {
  await client.end();
}
