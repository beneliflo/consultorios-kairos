import "server-only";
import { and, asc, eq, gt, gte, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { getDb } from "@/db";
import {
  appointments,
  blocks,
  messages,
  patients,
  professionals,
  workingHours,
  type Professional,
} from "@/db/schema";
import { OVERLAP_VIOLATION, pgCode } from "./form";
import { freeSlots, isWithinWorkingHours, overlaps } from "./slots";
import { dateKey, dayRange, minutesWithin, timeKey, toInstant, toMinutes, weekday } from "./time";

export async function getProfessionals(includeInactive = false): Promise<Professional[]> {
  const db = await getDb();
  return db
    .select()
    .from(professionals)
    .where(includeInactive ? undefined : eq(professionals.active, true))
    .orderBy(asc(professionals.name));
}

export async function getAppointments(from: Date, to: Date, professionalId?: string) {
  const db = await getDb();
  return db
    .select({ appointment: appointments, patient: patients, professional: professionals })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(professionals, eq(professionals.id, appointments.professionalId))
    .where(
      and(
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        professionalId ? eq(appointments.professionalId, professionalId) : undefined,
      ),
    )
    .orderBy(asc(appointments.startsAt));
}
export type AppointmentRow = Awaited<ReturnType<typeof getAppointments>>[number];

export async function getBlocks(from: Date, to: Date, professionalId?: string) {
  const db = await getDb();
  return db
    .select()
    .from(blocks)
    .where(
      and(
        lt(blocks.startsAt, to),
        gt(blocks.endsAt, from),
        professionalId ? or(isNull(blocks.professionalId), eq(blocks.professionalId, professionalId)) : undefined,
      ),
    )
    .orderBy(asc(blocks.startsAt));
}

export async function getWorkingHours(professionalIds: string[]) {
  if (!professionalIds.length) return [];
  const db = await getDb();
  return db
    .select()
    .from(workingHours)
    .where(inArray(workingHours.professionalId, professionalIds))
    .orderBy(asc(workingHours.weekday), asc(workingHours.startTime));
}

async function dayAvailability(professionalId: string, day: string, excludeId?: string) {
  const db = await getDb();
  const { from, to } = dayRange(day);
  const [working, dayBlocks, taken] = await Promise.all([
    getWorkingHours([professionalId]),
    getBlocks(from, to, professionalId),
    db
      .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt })
      .from(appointments)
      .where(
        and(
          eq(appointments.professionalId, professionalId),
          ne(appointments.status, "cancelled"),
          lt(appointments.startsAt, to),
          gt(appointments.endsAt, from),
          excludeId ? ne(appointments.id, excludeId) : undefined,
        ),
      ),
  ]);
  const toRange = (r: { startsAt: Date; endsAt: Date }) => ({
    start: minutesWithin(r.startsAt, day),
    end: minutesWithin(r.endsAt, day),
  });
  return {
    working: working.filter((w) => w.weekday === weekday(day)),
    blocks: dayBlocks.map((b) => ({ ...toRange(b), reason: b.reason })),
    taken: taken.map(toRange),
  };
}

export async function getFreeSlots(professionalId: string, day: string, duration: number, excludeId?: string) {
  const db = await getDb();
  const [professional] = await db.select().from(professionals).where(eq(professionals.id, professionalId));
  const today = dateKey(new Date());
  if (!professional) return { slots: [], message: "Elegí un profesional." };
  if (day < today) return { slots: [], message: "Esa fecha ya pasó." };

  const { working, blocks: dayBlocks, taken } = await dayAvailability(professionalId, day, excludeId);
  const slots = freeSlots({
    working,
    busy: [...dayBlocks, ...taken],
    duration,
    step: professional.slotMinutes,
    notBefore: day === today ? toMinutes(timeKey(new Date())) : 0,
  });
  if (slots.length) return { slots };
  if (!working.length) return { slots, message: "No atiende ese día." };
  if (dayBlocks.length) {
    const reason = dayBlocks[0].reason;
    return { slots, message: `Fecha bloqueada${reason ? `: ${reason}` : ""}.` };
  }
  return { slots, message: "No quedan horarios libres ese día." };
}

/** Motivo por el que no se puede dar un turno, o null si está todo bien. */
export async function checkSlot(options: {
  professionalId: string;
  day: string;
  time: string;
  duration: number;
  outsideHours: boolean;
  excludeId?: string;
}): Promise<string | null> {
  const { professionalId, day, time, duration, outsideHours, excludeId } = options;
  if (toInstant(day, time) < new Date()) return "Ese horario ya pasó.";
  const range = { start: toMinutes(time), end: toMinutes(time) + duration };
  if (range.end > 1440) return "El turno no puede terminar al día siguiente.";
  const { working, blocks: dayBlocks, taken } = await dayAvailability(professionalId, day, excludeId);
  const block = dayBlocks.find((b) => overlaps(range, b));
  if (block) return `Ese horario está bloqueado${block.reason ? ` (${block.reason})` : ""}.`;
  if (taken.some((t) => overlaps(range, t))) return "Ese horario ya está ocupado. Elegí otro.";
  if (!outsideHours && !isWithinWorkingHours(range, working)) {
    return "Ese horario está fuera del horario de atención.";
  }
  return null;
}

/** Si dos personas toman el mismo horario a la vez, la base rechaza la segunda. */
export const isOverlapError = (error: unknown) => pgCode(error) === OVERLAP_VIOLATION;

/** Turno listo para mostrar en el navegador. */
export async function toViews(rows: AppointmentRow[]) {
  const ids = rows.map((r) => r.appointment.id);
  const db = await getDb();
  const reminders = ids.length
    ? await db
        .select({ appointmentId: messages.appointmentId, status: messages.status })
        .from(messages)
        .where(and(inArray(messages.appointmentId, ids), eq(messages.kind, "patient_reminder")))
        .orderBy(asc(messages.createdAt))
    : [];
  const lastReminder = new Map(reminders.map((r) => [r.appointmentId, r.status]));
  const now = new Date();
  return rows.map(({ appointment: a, patient, professional }) => {
    const day = dateKey(a.startsAt);
    return {
      id: a.id,
      day,
      time: timeKey(a.startsAt),
      start: minutesWithin(a.startsAt, day),
      end: minutesWithin(a.endsAt, day),
      past: a.startsAt < now,
      status: a.status,
      statusBy: a.statusBy,
      reason: a.reason,
      reminder: lastReminder.get(a.id) ?? null,
      professional: { id: professional.id, name: professional.name, color: professional.color },
      patient: {
        id: patient.id,
        firstName: patient.firstName,
        lastName: patient.lastName,
        dni: patient.dni,
        phone: patient.phone,
        insurance: patient.insurance,
        whatsappOptIn: patient.whatsappOptIn,
      },
    };
  });
}
export type AppointmentView = Awaited<ReturnType<typeof toViews>>[number];
