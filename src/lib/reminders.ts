import "server-only";
import { and, asc, eq, gt, gte, inArray, isNotNull, lt, lte, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  appointments,
  messages,
  patients,
  professionals,
  settings,
  type Appointment,
  type Message,
  type Patient,
  type Professional,
  type Settings,
} from "@/db/schema";
import { addDays, dateKey, dayRange, longDay, timeKey, toInstant } from "./time";
import { isLive, renderTemplate, SendError, sendTemplate, sendText } from "./whatsapp";

const HOUR = 3_600_000;
const MAX_ATTEMPTS = 3;
// A los pacientes sólo se les escribe en horario razonable.
const QUIET_BEFORE = "08:00";
const QUIET_AFTER = "21:00";
// Si el proceso estuvo caído, pasado este margen el resumen ya no se manda.
const SUMMARY_GRACE = 3 * HOUR;

type Outgoing = Pick<Message, "dedupeKey" | "kind" | "recipientName" | "recipientPhone" | "body"> &
  Partial<Pick<Message, "appointmentId" | "appointmentStartsAt" | "professionalId">>;

/**
 * Reserva el mensaje en la base y recién después lo envía. La clave única hace
 * que dos ejecuciones simultáneas nunca manden el mismo mensaje.
 */
async function deliver(message: Outgoing, send: () => Promise<string>): Promise<Message | null> {
  const db = await getDb();
  const live = isLive();
  const [claimed] = await db
    .insert(messages)
    .values({
      ...message,
      // Lo simulado no cuenta como enviado cuando después se conecta WhatsApp.
      dedupeKey: live ? message.dedupeKey : `sim:${message.dedupeKey}`,
      status: live ? "sending" : "simulated",
    })
    .onConflictDoUpdate({
      target: messages.dedupeKey,
      set: {
        status: "sending",
        attempts: sql`${messages.attempts} + 1`,
        recipientPhone: message.recipientPhone,
        error: null,
        updatedAt: new Date(),
      },
      setWhere: and(
        eq(messages.status, "failed"),
        eq(messages.retryable, true),
        lt(messages.attempts, MAX_ATTEMPTS),
      ),
    })
    .returning();
  if (!claimed) return null;
  if (!live) return claimed;

  let result: Partial<Message>;
  try {
    result = { providerId: await send(), status: "sent", retryable: false };
  } catch (error) {
    if (!(error instanceof SendError)) throw error;
    result = { status: "failed", error: error.message, retryable: error.retryable };
  }
  const [updated] = await db
    .update(messages)
    .set({ ...result, updatedAt: new Date() })
    .where(eq(messages.id, claimed.id))
    .returning();
  return updated;
}

type ReminderRow = { appointment: Appointment; patient: Patient; professional: Professional };

export function reminderParams({ appointment, patient, professional }: ReminderRow, config: Settings) {
  return [
    patient.firstName,
    professional.name,
    longDay(dateKey(appointment.startsAt)),
    timeKey(appointment.startsAt),
    config.clinicAddress ? `${config.clinicName} (${config.clinicAddress})` : config.clinicName,
  ];
}

function deliverReminder(row: ReminderRow, config: Settings, dedupeKey: string) {
  const { appointment, patient } = row;
  const phone = patient.phone!;
  const params = reminderParams(row, config);
  return deliver(
    {
      dedupeKey,
      kind: "patient_reminder",
      appointmentId: appointment.id,
      appointmentStartsAt: appointment.startsAt,
      recipientName: `${patient.firstName} ${patient.lastName}`,
      recipientPhone: phone,
      body: renderTemplate("patientReminder", params),
    },
    () => sendTemplate(phone, "patientReminder", params),
  );
}

async function reminderRows(where: SQL | undefined): Promise<ReminderRow[]> {
  const db = await getDb();
  return db
    .select({ appointment: appointments, patient: patients, professional: professionals })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .innerJoin(professionals, eq(professionals.id, appointments.professionalId))
    .where(where)
    .orderBy(asc(appointments.startsAt));
}

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  return row;
}

async function runPatientReminders(config: Settings, now: Date) {
  const time = timeKey(now);
  if (!config.patientReminders || time < QUIET_BEFORE || time >= QUIET_AFTER) return [];
  const rows = await reminderRows(
      and(
        inArray(appointments.status, ["pending", "confirmed"]),
        gt(appointments.startsAt, new Date(now.getTime() + HOUR)),
        lte(appointments.startsAt, new Date(now.getTime() + config.reminderHours * HOUR)),
        eq(patients.whatsappOptIn, true),
        isNotNull(patients.phone),
      ),
  );
  return rows.map(
    (row) => () =>
      deliverReminder(
        row,
        config,
        `patient:${row.appointment.id}:${row.appointment.startsAt.toISOString()}`,
      ),
  );
}

const SUMMARY_MAX_CHARS = 700; // el cuerpo completo de la plantilla admite 1024

export function summaryList(items: { time: string; name: string }[]): string {
  let text = "";
  for (const [i, item] of items.entries()) {
    const next = `${i ? " · " : ""}${item.time} ${item.name}`;
    if (text.length + next.length > SUMMARY_MAX_CHARS) return `${text} · y ${items.length - i} más`;
    text += next;
  }
  return text;
}

async function runProfessionalSummaries(config: Settings, now: Date) {
  const today = dateKey(now);
  const scheduled = toInstant(today, config.summaryTime);
  const late = now.getTime() - scheduled.getTime();
  if (late < 0 || late > SUMMARY_GRACE) return [];

  const day = config.summaryDay === "day_before" ? addDays(today, 1) : today;
  const { from, to } = dayRange(day);
  const rows = await reminderRows(
      and(
        inArray(appointments.status, ["pending", "confirmed"]),
        gte(appointments.startsAt, from),
        lt(appointments.startsAt, to),
        eq(professionals.active, true),
        eq(professionals.dailySummary, true),
        isNotNull(professionals.phone),
      ),
  );

  const byProfessional = Map.groupBy(rows, (row) => row.professional.id);
  return [...byProfessional.values()].map((list) => () => {
    const { professional } = list[0];
    const phone = professional.phone!;
    const params = [
      professional.name,
      longDay(day),
      list.length === 1 ? "1 turno" : `${list.length} turnos`,
      summaryList(
        list.map(({ appointment, patient }) => ({
          time: timeKey(appointment.startsAt),
          name: `${patient.firstName} ${patient.lastName}`,
        })),
      ),
    ];
    return deliver(
      {
        dedupeKey: `summary:${professional.id}:${day}`,
        kind: "professional_summary",
        professionalId: professional.id,
        recipientName: professional.name,
        recipientPhone: phone,
        body: renderTemplate("professionalSummary", params),
      },
      () => sendTemplate(phone, "professionalSummary", params),
    );
  });
}

export type RunResult = { sent: number; simulated: number; failed: number };

/** Manda todo lo que corresponda en este momento. Se puede ejecutar las veces que haga falta. */
export async function runReminders(now = new Date()): Promise<RunResult> {
  const config = await getSettings();
  const jobs = [
    ...(await runPatientReminders(config, now)),
    ...(await runProfessionalSummaries(config, now)),
  ];
  const result: RunResult = { sent: 0, simulated: 0, failed: 0 };
  const BATCH = 5;
  for (let i = 0; i < jobs.length; i += BATCH) {
    for (const message of await Promise.all(jobs.slice(i, i + BATCH).map((job) => job()))) {
      if (message?.status === "sent") result.sent++;
      if (message?.status === "simulated") result.simulated++;
      if (message?.status === "failed") result.failed++;
    }
  }
  return result;
}

/** Envío manual desde el detalle del turno. */
export async function sendReminderNow(appointmentId: string): Promise<{ message?: Message; error?: string }> {
  const [row] = await reminderRows(eq(appointments.id, appointmentId));
  if (!row) return { error: "El turno ya no existe." };
  if (!["pending", "confirmed"].includes(row.appointment.status) || row.appointment.startsAt < new Date()) {
    return { error: "Sólo se puede recordar un turno próximo y vigente." };
  }
  if (!row.patient.phone) return { error: "El paciente no tiene un celular cargado." };
  if (!row.patient.whatsappOptIn) return { error: "El paciente no aceptó recibir mensajes por WhatsApp." };
  const minute = Math.floor(Date.now() / 60_000); // un doble clic no manda dos mensajes
  const message = await deliverReminder(row, await getSettings(), `manual:${appointmentId}:${minute}`);
  return message ? { message } : { error: "Ya se envió un recordatorio recién. Esperá un minuto." };
}

// ---------- Respuestas que llegan por WhatsApp ----------

type WebhookValue = {
  statuses?: { id: string; status: string; errors?: { title?: string; code?: number }[] }[];
  messages?: {
    id: string;
    from?: string;
    type: string;
    context?: { id?: string };
    button?: { payload?: string; text?: string };
  }[];
};
export type WebhookPayload = { entry?: { changes?: { field?: string; value?: WebhookValue }[] }[] };

const PREVIOUS_STATUSES = {
  sent: ["sending"],
  delivered: ["sending", "sent"],
  read: ["sending", "sent", "delivered"],
  failed: ["sending", "sent"],
} as const satisfies Record<string, Message["status"][]>;

async function applyStatus(status: NonNullable<WebhookValue["statuses"]>[number]) {
  if (!(status.status in PREVIOUS_STATUSES)) return;
  const next = status.status as keyof typeof PREVIOUS_STATUSES;
  const reason = status.errors?.[0];
  const db = await getDb();
  await db
    .update(messages)
    .set({
      status: next,
      error: next === "failed" ? `${reason?.title ?? "No se pudo entregar."} (código ${reason?.code ?? "?"})` : null,
      updatedAt: new Date(),
    })
    // Los avisos pueden llegar desordenados: el estado nunca retrocede.
    .where(and(eq(messages.providerId, status.id), inArray(messages.status, [...PREVIOUS_STATUSES[next]])));
}

async function answerButton(contextId: string, action: "confirm" | "cancel", now: Date) {
  const db = await getDb();
  const [found] = await db
    .select({ message: messages, appointment: appointments })
    .from(messages)
    .innerJoin(appointments, eq(appointments.id, messages.appointmentId))
    .where(eq(messages.providerId, contextId));
  if (!found) return null;

  const { appointment, message } = found;
  const { clinicPhone } = await getSettings();
  const contact = clinicPhone ? ` Escribinos o llamanos al ${clinicPhone}.` : " Comunicate con el consultorio.";
  const when = `${longDay(dateKey(appointment.startsAt))} a las ${timeKey(appointment.startsAt)}`;
  const result = { message, text: "" };

  const rescheduled = message.appointmentStartsAt?.getTime() !== appointment.startsAt.getTime();
  if (rescheduled) {
    result.text = `Ese turno cambió de horario: ahora es el ${when}. Si no podés venir, avisanos.${contact}`;
    return result;
  }
  if (appointment.startsAt <= now) {
    result.text = `Ese turno ya pasó.${contact}`;
    return result;
  }
  const [updated] = await db
    .update(appointments)
    .set({ status: action === "confirm" ? "confirmed" : "cancelled", statusBy: "patient", statusAt: now })
    .where(
      and(
        eq(appointments.id, appointment.id),
        eq(appointments.startsAt, appointment.startsAt),
        inArray(appointments.status, ["pending", "confirmed"]),
      ),
    )
    .returning();
  if (!updated) {
    result.text = `Ese turno ya no está vigente.${contact}`;
  } else if (action === "confirm") {
    result.text = `¡Gracias! Tu turno del ${when} quedó confirmado.`;
  } else {
    result.text = `Listo, cancelamos tu turno del ${when}. Si querés otro horario, pedilo cuando quieras.${contact}`;
  }
  return result;
}

const norm = (value?: string) => (value ?? "").trim().toUpperCase();

export async function handleWebhook(payload: WebhookPayload, now = new Date()) {
  const values = (payload.entry ?? [])
    .flatMap((entry) => entry.changes ?? [])
    .filter((change) => change.field === "messages" && change.value)
    .map((change) => change.value!);

  for (const value of values) {
    for (const status of value.statuses ?? []) await applyStatus(status);

    for (const incoming of value.messages ?? []) {
      if (!incoming.from) continue;
      const phone = `+${incoming.from.replace(/\D/g, "")}`;

      if (incoming.type === "button" && incoming.context?.id) {
        const pressed = [norm(incoming.button?.payload), norm(incoming.button?.text)];
        const action = pressed.some((p) => p === "CONFIRMAR" || p === "CONFIRMO")
          ? "confirm"
          : pressed.some((p) => p.startsWith("CANCELAR"))
            ? "cancel"
            : null;
        const answer = action && (await answerButton(incoming.context.id, action, now));
        if (answer) {
          await deliver(
            {
              dedupeKey: `reply:${incoming.id}`,
              kind: "auto_reply",
              appointmentId: answer.message.appointmentId,
              recipientName: answer.message.recipientName,
              recipientPhone: phone,
              body: answer.text,
            },
            () => sendText(phone, answer.text),
          );
        }
      } else if (["text", "audio", "image", "document"].includes(incoming.type)) {
        // Nadie lee ese número: se avisa como mucho una vez por día a cada persona.
        const { clinicName, clinicPhone } = await getSettings();
        const text =
          `Este número de ${clinicName} sólo manda recordatorios automáticos y no recibe mensajes.` +
          (clinicPhone ? ` Para hablar con el consultorio: ${clinicPhone}.` : "");
        await deliver(
          {
            dedupeKey: `info:${phone}:${dateKey(now)}`,
            kind: "auto_reply",
            recipientName: phone,
            recipientPhone: phone,
            body: text,
          },
          () => sendText(phone, text),
        );
      }
    }
  }
}
