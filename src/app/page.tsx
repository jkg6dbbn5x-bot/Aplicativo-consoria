import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { sessionUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (await sessionUserId()) redirect("/app");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  redirect(n === 0 ? "/setup" : "/login");
}
