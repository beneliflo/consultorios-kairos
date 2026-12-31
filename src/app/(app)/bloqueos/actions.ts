"use server";

import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { getDb } from "@/db";
import { appointments, blocks, patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import * as f from "@/lib/form";
import { addDays, dateKey, shortDay, timeKey, toInstant } from "@/lib/time";

const schema = z.object({
  professionalId: z.union([z.literal("").transform(() => null), f.id()]),
  fromDay: f.day("Elegí desde qué día."),
  toDay: z.union([z.literal("").transform(() => null), f.day()]),
  allDay: f.checkbox,
  fromTime: f.clock("Elegí desde qué hora.").optional(),
  toTime: f.clock("Elegí hasta qué hora.").optional(),
  reason: f.text(120),
});

export type BlockResult = ActionState & { conflicts?: string[] };

export async function createBlock(data: FormData): Promise<BlockResult> {
  await requireUser();
  const parsed = f.parseForm(schema, data);
  if (parsed.error !== undefined) return { error: parsed.error };
  const { professionalId, fromDay, allDay, fromTime, toTime, reason } = parsed.data;
  const toDay = parsed.data.toDay ?? fromDay;
  if (toDay < fromDay) return { error: "La fecha final es anterior a la inicial." };
  if (toDay < dateKey(new Date())) return { error: "Esas fechas ya pasaron." };

  // Con horario, se bloquea esa franja en cada uno de los días.
  const ranges: { startsAt: Date; endsAt: Date }[] = [];
  if (allDay) {
    ranges.push({ startsAt: toInstant(fromDay, "00:00"), endsAt: toInstant(addDays(toDay, 1), "00:00") });
  } else {
    if (!fromTime || !toTime) return { error: "Elegí el horario a bloquear." };
    if (toTime <= fromTime) return { error: "La hora final tiene que ser posterior a la inicial." };
    if (addDays(fromDay, 92) < toDay) return { error: "Por franja horaria se pueden bloquear hasta 3 meses por vez." };
    for (let day = fromDay; day <= toDay; day = addDays(day, 1)) {
      ranges.push({ startsAt: toInstant(day, fromTime), endsAt: toInstant(day, toTime) });
    }
  }

  const db = await getDb();
  await db.insert(blocks).values(ranges.map((range) => ({ ...range, professionalId, reason })));

  const candidates = await db
    .select({ appointment: appointments, patient: patients })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(
      and(
        inArray(appointments.status, ["pending", "confirmed"]),
        gt(appointments.startsAt, new Date()),
        lt(appointments.startsAt, ranges.at(-1)!.endsAt),
        gt(appointments.endsAt, ranges[0].startsAt),
        professionalId ? eq(appointments.professionalId, professionalId) : undefined,
      ),
    )
    .orderBy(asc(appointments.startsAt));
  const conflicts = candidates
    .filter(({ appointment: a }) => ranges.some((r) => a.startsAt < r.endsAt && a.endsAt > r.startsAt))
    .map(
      ({ appointment: a, patient: p }) =>
        `${shortDay(dateKey(a.startsAt))} ${timeKey(a.startsAt)}, ${p.firstName} ${p.lastName}`,
    );
  refresh();
  return { ok: "Bloqueo creado. Esas fechas ya no aceptan turnos.", conflicts };
}

export async function deleteBlock(blockId: string): Promise<ActionState> {
  await requireUser();
  const db = await getDb();
  await db.delete(blocks).where(eq(blocks.id, z.uuid().parse(blockId)));
  refresh();
  return {};
}
