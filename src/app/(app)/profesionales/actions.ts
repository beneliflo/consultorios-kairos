"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { professionals, workingHours } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import * as f from "@/lib/form";

const schema = z
  .object({
    name: f.required("Escribí el nombre."),
    specialty: f.text(120),
    phone: f.phone,
    color: z.string().regex(/^#[0-9a-f]{6}$/i, "Elegí un color."),
    slotMinutes: z.coerce.number().int().min(5, "La duración mínima es de 5 minutos.").max(240, "La duración máxima es de 4 horas."),
    dailySummary: f.checkbox,
  })
  .refine((v) => !v.dailySummary || v.phone, "Para mandarle la agenda hace falta su celular.");

const hoursSchema = z.array(
  z.object({ weekday: z.number().int().min(0).max(6), startTime: f.clock(), endTime: f.clock() }),
);

export async function saveProfessional(professionalId: string | null, data: FormData): Promise<ActionState> {
  await requireAdmin();
  const parsed = f.parseForm(schema, data);
  if (parsed.error !== undefined) return { error: parsed.error };

  const hours = hoursSchema.safeParse(JSON.parse(String(data.get("hours") ?? "[]")));
  if (!hours.success) return { error: "Completá todos los horarios de atención." };
  for (const h of hours.data) {
    if (h.endTime <= h.startTime) return { error: "Hay un horario que termina antes de empezar." };
    if (hours.data.some((o) => o !== h && o.weekday === h.weekday && o.startTime < h.endTime && h.startTime < o.endTime)) {
      return { error: "Hay dos horarios superpuestos en el mismo día." };
    }
  }

  const db = await getDb();
  await db.transaction(async (tx) => {
    let id = professionalId;
    if (id) {
      await tx.update(professionals).set(parsed.data).where(eq(professionals.id, z.uuid().parse(id)));
      await tx.delete(workingHours).where(eq(workingHours.professionalId, id));
    } else {
      [{ id }] = await tx.insert(professionals).values(parsed.data).returning({ id: professionals.id });
    }
    if (hours.data.length) await tx.insert(workingHours).values(hours.data.map((h) => ({ ...h, professionalId: id! })));
  });
  if (!professionalId) redirect("/profesionales");
  refresh();
  return { ok: "Cambios guardados." };
}

export async function setProfessionalActive(professionalId: string, active: boolean): Promise<ActionState> {
  await requireAdmin();
  const db = await getDb();
  await db.update(professionals).set({ active }).where(eq(professionals.id, z.uuid().parse(professionalId)));
  refresh();
  return {};
}
