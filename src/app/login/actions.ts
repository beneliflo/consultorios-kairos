"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getUser, login, logout, revokeSessions } from "@/lib/auth";
import { newPassword } from "@/lib/form";
import { hashPassword, verifyPassword } from "@/lib/password";

export async function loginAction(data: FormData): Promise<ActionState> {
  const email = String(data.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(data.get("password") ?? "").slice(0, 200);
  if (!email || !password) return { error: "Completá el email y la clave." };
  const { error } = await login(email, password);
  if (error) return { error };
  redirect("/");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}

/** Reemplaza la clave que puso el administrador. Es lo único permitido hasta hacerlo. */
export async function chooseOwnPassword(data: FormData): Promise<ActionState> {
  const session = (await getUser()) ?? redirect("/login");
  if (!session.mustChangePassword) redirect("/");
  const next = newPassword.safeParse(data.get("next"));
  if (!next.success) return { error: next.error.issues[0].message };
  if (next.data !== data.get("repeat")) return { error: "Las claves no coinciden." };

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, session.id));
  if (await verifyPassword(next.data, user.passwordHash)) {
    return { error: "Elegí una clave distinta de la que te dieron." };
  }
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(next.data), mustChangePassword: false })
    // Si el administrador la volvió a cambiar mientras tanto, gana la suya.
    .where(and(eq(users.id, session.id), eq(users.passwordHash, user.passwordHash)));
  await revokeSessions(session.id, true);
  redirect("/");
}
