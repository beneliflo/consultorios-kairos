import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { loginAttempts, sessions, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "./password";

const COOKIE = "kairos_session";
const SESSION_HOURS = 12;
const ATTEMPT_WINDOW_MINUTES = 15;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type SessionUser = { id: string; name: string; email: string; role: "admin" | "staff"; mustChangePassword: boolean };

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      mustChangePassword: users.mustChangePassword,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    );
  return user ?? null;
});

/** Toda página y toda acción del backoffice empieza por acá. */
export async function requireUser(): Promise<SessionUser> {
  const user = (await getUser()) ?? redirect("/login");
  if (user.mustChangePassword) redirect("/nueva-clave");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  return user;
}

// Se compara contra esta clave cuando el email no existe, para que la
// respuesta tarde lo mismo y no revele qué emails están registrados.
let decoy: Promise<string> | undefined;

export async function login(email: string, password: string): Promise<{ error?: string }> {
  const db = await getDb();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const since = new Date(Date.now() - ATTEMPT_WINDOW_MINUTES * 60_000);

  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, since));
  const recent = await db
    .select({ email: loginAttempts.email, ip: loginAttempts.ip })
    .from(loginAttempts);
  const sameIp = recent.filter((a) => a.ip === ip);
  if (
    sameIp.filter((a) => a.email === email).length >= 5 ||
    sameIp.length >= 20 ||
    recent.filter((a) => a.email === email).length >= 30
  ) {
    return { error: `Demasiados intentos. Probá de nuevo en ${ATTEMPT_WINDOW_MINUTES} minutos.` };
  }
  // Se registra antes de verificar para que intentos simultáneos también cuenten.
  const [attempt] = await db
    .insert(loginAttempts)
    .values({ email, ip })
    .returning({ id: loginAttempts.id });

  const [user] = await db.select().from(users).where(eq(users.email, email));
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  const valid = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  if (!user || !user.active || !valid) return { error: "El email o la clave no son correctos." };

  await db.delete(loginAttempts).where(eq(loginAttempts.id, attempt.id));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3_600_000);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId: user.id, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return {};
}

export async function logout() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  store.delete(COOKIE);
}

/** Cierra las sesiones de un usuario; `keepCurrent` conserva la de este navegador. */
export async function revokeSessions(userId: string, keepCurrent = false) {
  const db = await getDb();
  const token = keepCurrent ? (await cookies()).get(COOKIE)?.value : undefined;
  await db
    .delete(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        token ? ne(sessions.tokenHash, hashToken(token)) : undefined,
      ),
    );
}
