"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import * as f from "@/lib/form";

const schema = z
  .object({
    firstName: f.required("Escribí el nombre."),
    lastName: f.required("Escribí el apellido."),
    dni: f.text(20).transform((v) => v.replace(/[.\s-]/g, "") || null),
    phone: f.phone,
    email: z.union([z.literal("").transform(() => null), z.email("El email no es válido.")]),
    birthDate: z.union([z.literal("").transform(() => null), f.day("La fecha de nacimiento no es válida.")]),
    insurance: f.text(120),
    insuranceNumber: f.text(60),
    notes: f.text(4000),
    whatsappOptIn: f.checkbox,
  })
  .refine((v) => !v.whatsappOptIn || v.phone, "Para mandar recordatorios hace falta un celular.");

export async function savePatient(patientId: string | null, data: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = f.parseForm(schema, data);
  if (parsed.error !== undefined) return { error: parsed.error };
  const db = await getDb();
  let created: string | undefined;
  try {
    if (patientId) {
      await db.update(patients).set(parsed.data).where(eq(patients.id, z.uuid().parse(patientId)));
    } else {
      [{ id: created }] = await db.insert(patients).values(parsed.data).returning({ id: patients.id });
    }
  } catch (error) {
    if (f.pgCode(error) === f.UNIQUE_VIOLATION) return { error: "Ya hay un paciente con ese DNI." };
    throw error;
  }
  if (created) redirect(`/pacientes/${created}`);
  refresh();
  return { ok: "Cambios guardados." };
}

export async function setArchived(patientId: string, archived: boolean): Promise<ActionState> {
  await requireUser();
  const db = await getDb();
  await db
    .update(patients)
    .set({ archivedAt: archived ? new Date() : null })
    .where(eq(patients.id, z.uuid().parse(patientId)));
  refresh();
  return {};
}
