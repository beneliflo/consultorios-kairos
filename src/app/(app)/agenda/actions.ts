"use server";

import { and, asc, eq, ilike, inArray, isNull, or } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { appointments, patients } from "@/db/schema";
import { checkSlot, getFreeSlots, isOverlapError } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import * as f from "@/lib/form";
import { sendReminderNow } from "@/lib/reminders";
import { isDateKey, toInstant } from "@/lib/time";

export async function searchPatients(query: string) {
  await requireUser();
  const words = String(query).trim().split(/\s+/).filter(Boolean).slice(0, 4);
  const db = await getDb();
  return db
    .select({ id: patients.id, firstName: patients.firstName, lastName: patients.lastName, dni: patients.dni })
    .from(patients)
    .where(
      and(
        isNull(patients.archivedAt),
        ...words.map((word) => {
          const like = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
          return or(ilike(patients.firstName, like), ilike(patients.lastName, like), ilike(patients.dni, like));
        }),
      ),
    )
    .orderBy(asc(patients.lastName), asc(patients.firstName))
    .limit(8);
}

export async function loadSlots(professionalId: string, day: string, duration: number, excludeId?: string) {
  await requireUser();
  const valid = z.uuid().safeParse(professionalId).success && isDateKey(day) && duration >= 5 && duration <= 480;
  if (!valid) return { slots: [], message: "Elegí un profesional y una fecha." };
  return getFreeSlots(professionalId, day, duration, excludeId);
}

const bookingSchema = z.object({
  appointmentId: f.id().optional(),
  professionalId: f.id("Elegí un profesional."),
  day: f.day(),
  time: f.clock("Elegí un horario."),
  duration: z.coerce.number().int().min(5, "Duración inválida.").max(480, "Duración inválida."),
  reason: f.text(300),
  outsideHours: f.checkbox,
  patientId: f.id().optional(),
});

const quickPatientSchema = z.object({
  firstName: f.required("Escribí el nombre del paciente."),
  lastName: f.required("Escribí el apellido del paciente."),
  phone: f.phone,
  whatsappOptIn: f.checkbox,
});

export async function saveAppointment(data: FormData): Promise<ActionState> {
  await requireUser();
  const parsed = f.parseForm(bookingSchema, data);
  if (parsed.error !== undefined) return { error: parsed.error };
  const { appointmentId, professionalId, day, time, duration, reason, outsideHours, patientId } = parsed.data;

  let newPatient: z.output<typeof quickPatientSchema> | undefined;
  if (!appointmentId && !patientId) {
    if (!data.has("firstName")) return { error: "Elegí un paciente." };
    const quick = f.parseForm(quickPatientSchema, data);
    if (quick.error !== undefined) return { error: quick.error };
    newPatient = quick.data;
  }

  const problem = await checkSlot({ professionalId, day, time, duration, outsideHours, excludeId: appointmentId });
  if (problem) return { error: problem };

  const startsAt = toInstant(day, time);
  const slot = { professionalId, startsAt, endsAt: new Date(startsAt.getTime() + duration * 60_000), reason };
  const db = await getDb();
  try {
    if (appointmentId) {
      const [current] = await db.select().from(appointments).where(eq(appointments.id, appointmentId));
      if (!current || !["pending", "confirmed"].includes(current.status)) {
        return { error: "Ese turno ya no se puede reprogramar." };
      }
      const moved = current.startsAt.getTime() !== startsAt.getTime();
      await db
        .update(appointments)
        // Con un horario nuevo hay que volver a confirmar.
        .set({ ...slot, ...(moved && { status: "pending", statusBy: "clinic", statusAt: new Date() }) })
        .where(and(eq(appointments.id, appointmentId), inArray(appointments.status, ["pending", "confirmed"])));
    } else {
      await db.transaction(async (tx) => {
        const [{ id }] = newPatient
          ? await tx.insert(patients).values(newPatient).returning({ id: patients.id })
          : [{ id: patientId! }];
        await tx.insert(appointments).values({ ...slot, patientId: id });
      });
    }
  } catch (error) {
    if (isOverlapError(error)) return { error: "Alguien acaba de ocupar ese horario. Elegí otro." };
    throw error;
  }
  refresh();
  return { ok: "Turno guardado." };
}

const statusSchema = z.enum(["pending", "confirmed", "attended", "no_show", "cancelled"]);

export async function setStatus(appointmentId: string, status: string): Promise<ActionState> {
  await requireUser();
  const next = statusSchema.safeParse(status);
  if (!z.uuid().safeParse(appointmentId).success || !next.success) return { error: "Datos inválidos." };
  const db = await getDb();
  try {
    await db
      .update(appointments)
      .set({ status: next.data, statusBy: "clinic", statusAt: new Date() })
      .where(eq(appointments.id, appointmentId));
  } catch (error) {
    // Reactivar un turno cancelado cuyo horario ya se dio a otra persona.
    if (isOverlapError(error)) return { error: "Ese horario ya se dio a otro paciente." };
    throw error;
  }
  refresh();
  return {};
}

export async function remindNow(appointmentId: string): Promise<ActionState> {
  await requireUser();
  if (!z.uuid().safeParse(appointmentId).success) return { error: "Datos inválidos." };
  const { message, error } = await sendReminderNow(appointmentId);
  refresh();
  if (error || !message) return { error };
  if (message.status === "failed") return { error: message.error ?? "No se pudo enviar." };
  return {
    ok: message.status === "simulated" ? "Recordatorio simulado: WhatsApp todavía no está conectado." : "Recordatorio enviado.",
  };
}
