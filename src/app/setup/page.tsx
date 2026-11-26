import Image from "next/image";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { SetupForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Configuração inicial" };

export default async function SetupPage() {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  if (n > 0) redirect("/login");
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Image className="logo" src="/logo.png" alt="ConsorIA — Central digital do consultor" width={150} height={42} priority />
        <h1>Bem-vindo à ConsorIA</h1>
        <p className="lead">Crie a conta do administrador da plataforma. Depois você convida os consultores pelo painel.</p>
        <SetupForm />
      </div>
    </div>
  );
}
