import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/app");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  if (n === 0) redirect("/setup");
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Image className="logo" src="/logo.png" alt="ConsorIA — Central digital do consultor" width={150} height={42} priority />
        <h1>Entrar</h1>
        <p className="lead">Seu marketing com IA, em um só lugar.</p>
        <LoginForm />
        <p className="small muted" style={{ marginTop: 16, textAlign: "center" }}>
          Esqueceu a senha? Peça um novo link ao administrador. · <Link className="link" href="/privacidade">Privacidade</Link>
        </p>
      </div>
    </div>
  );
}
