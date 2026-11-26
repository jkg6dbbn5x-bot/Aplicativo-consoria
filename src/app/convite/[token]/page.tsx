import Image from "next/image";
import Link from "next/link";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { InviteForm } from "@/components/AuthForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Convite" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [u] = await db
    .select({ name: users.name })
    .from(users)
    .where(and(eq(users.inviteToken, token), gt(users.inviteExpiresAt, new Date())))
    .limit(1);
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Image className="logo" src="/logo.png" alt="ConsorIA — Central digital do consultor" width={150} height={42} priority />
        {u ? (
          <>
            <h1>Olá, {u.name.split(" ")[0]}!</h1>
            <p className="lead">Crie sua senha para acessar a sua central de marketing.</p>
            <InviteForm token={token} />
          </>
        ) : (
          <>
            <h1>Convite expirado</h1>
            <p className="lead">Este link não é mais válido. Peça um novo convite ao administrador.</p>
            <Link className="btn btn-o" href="/login">
              Ir para o login
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
