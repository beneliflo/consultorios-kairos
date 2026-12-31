"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { settings, users } from "@/db/schema";
import { requireAdmin, requireUser, revokeSessions } from "@/lib/auth";
import * as f from "@/lib/form";
import { hashPassword, verifyPassword } from "@/lib/password";

const settingsSchema = z.object({
  clinicName: f.required("Escribí el nombre del consultorio."),
  clinicAddress: f.text(200),
  clinicPhone: f.text(40),
  patientReminders: f.checkbox,
  reminderHours: z.coerce.number().refine((h) => [24, 48, 72].includes(h), "Elegí la anticipación."),
  summaryDay: z.enum(["same_day", "day_before"]),
  summaryTime: f.clock(),
});

export async function saveSettings(data: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = f.parseForm(settingsSchema, data);
  if (parsed.error !== undefined) return { error: parsed.error };
  const db = await getDb();
  await db.update(settings).set(parsed.data).where(eq(settings.id, 1));
  refresh();
  return { ok: "Ajustes guardados." };
}

export async function changePassword(data: FormData): Promise<ActionState> {
  const { id } = await requireUser();
  const next = f.newPassword.safeParse(data.get("next"));
  if (!next.success) return { error: next.error.issues[0].message };
  if (next.data !== data.get("repeat")) return { error: "Las claves nuevas no coinciden." };
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!(await verifyPassword(String(data.get("current") ?? "").slice(0, 200), user.passwordHash))) {
    return { error: "La clave actual no es correcta." };
  }
  await db.update(users).set({ passwordHash: await hashPassword(next.data) }).where(eq(users.id, id));
  await revokeSessions(id, true);
  return { ok: "Clave actualizada. Se cerraron tus otras sesiones." };
}

const userSchema = z.object({
  name: f.required("Escribí el nombre."),
  email: z.email("El email no es válido.").transform((v) => v.toLowerCase()),
  role: z.enum(["admin", "staff"]),
  password: f.newPassword,
});

export async function createUser(data: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = f.parseForm(userSchema, data);
  if (parsed.error !== undefined) return { error: parsed.error };
  const { password, ...values } = parsed.data;
  const db = await getDb();
  try {
    await db.insert(users).values({ ...values, passwordHash: await hashPassword(password), mustChangePassword: true });
  } catch (error) {
    if (f.pgCode(error) === f.UNIQUE_VIOLATION) return { error: "Ya hay un usuario con ese email." };
    throw error;
  }
  refresh();
  return { ok: "Usuario creado. Pasale la clave inicial: al ingresar va a tener que elegir una propia." };
}

export async function setUserActive(userId: string, active: boolean): Promise<ActionState> {
  const me = await requireAdmin();
  if (userId === me.id) return { error: "No podés desactivar tu propio usuario." };
  const db = await getDb();
  await db.update(users).set({ active }).where(eq(users.id, z.uuid().parse(userId)));
  if (!active) await revokeSessions(userId);
  refresh();
  return {};
}

export async function resetPassword(userId: string, data: FormData): Promise<ActionState> {
  await requireAdmin();
  const next = f.newPassword.safeParse(data.get("password"));
  if (!next.success) return { error: next.error.issues[0].message };
  const db = await getDb();
  await db.update(users).set({ passwordHash: await hashPassword(next.data), mustChangePassword: true }).where(eq(users.id, z.uuid().parse(userId)));
  await revokeSessions(userId);
  return { ok: "Clave cambiada. Se cerraron sus sesiones y al ingresar va a tener que elegir una propia." };
}
