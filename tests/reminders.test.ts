import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { createLocalDb } from "@/db/local";
import { appointments, messages, patients, professionals } from "@/db/schema";
import { toInstant } from "@/lib/time";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/db", () => ({ getDb: async () => state.db }));

const { handleWebhook, runReminders, summaryList } = await import("@/lib/reminders");
const { POST } = await import("@/app/api/whatsapp/route");

let db: Db;
let sent: { to: string; type: string; template?: { name: string }; text?: { body: string } }[];
let reply: () => Response;
let appointmentId: string;

const NOON = toInstant("2026-03-09", "12:00"); // lunes
const EVENING = toInstant("2026-03-09", "20:05");
const START = toInstant("2026-03-10", "10:00");

const book = (startsAt: Date, patientId: string, professionalId: string) =>
  db
    .insert(appointments)
    .values({ startsAt, endsAt: new Date(startsAt.getTime() + 1_800_000), patientId, professionalId })
    .returning();

beforeEach(async () => {
  db = await createLocalDb("");
  state.db = db;
  sent = [];
  reply = () => Response.json({ messages: [{ id: `wamid.${sent.length}` }] });
  vi.stubEnv("WHATSAPP_TOKEN", "test");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "1");
  vi.stubEnv("WHATSAPP_APP_SECRET", "secreto");
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return reply();
  });
  const [professional] = await db.insert(professionals).values({ name: "Dra. Paz", phone: "+5491155550001" }).returning();
  const [patient] = await db
    .insert(patients)
    .values({ firstName: "Ana", lastName: "Gil", phone: "+5491155550002", whatsappOptIn: true })
    .returning();
  [{ id: appointmentId }] = await book(START, patient.id, professional.id);
});

const status = async () =>
  (await db.select().from(appointments).where(eq(appointments.id, appointmentId)))[0].status;

const press = (payload: string, id = "in.1", contextId = "wamid.1") =>
  handleWebhook(
    {
      entry: [{ changes: [{ field: "messages", value: { messages: [
        { id, from: "5491155550002", type: "button", context: { id: contextId }, button: { payload, text: payload } },
      ] } }] }],
    },
    NOON,
  );

it("recuerda una sola vez aunque corra en simultáneo", async () => {
  await Promise.all([runReminders(NOON), runReminders(NOON)]);
  await runReminders(NOON);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: "+5491155550002", template: { name: "recordatorio_turno" } });
  const [message] = await db.select().from(messages);
  expect(message.body).toContain("Hola Ana, te recordamos tu turno con Dra. Paz el martes 10 de marzo a las 10:00");
});

it("no escribe de noche ni a quien no aceptó", async () => {
  await runReminders(toInstant("2026-03-10", "07:00"));
  await db.update(patients).set({ whatsappOptIn: false });
  await runReminders(NOON);
  expect(sent).toHaveLength(0);
});

it("manda al profesional la agenda del día siguiente a la hora configurada", async () => {
  await runReminders(NOON);
  await runReminders(EVENING);
  await runReminders(EVENING);
  expect(sent.map((m) => m.template?.name)).toEqual(["recordatorio_turno", "agenda_profesional"]);
  const list = await db.select().from(messages).where(eq(messages.kind, "professional_summary"));
  expect(list[0].body).toContain("1 turno: 10:00 Ana Gil");
});

it("reintenta errores temporales, no los definitivos", async () => {
  reply = () => Response.json({ error: { message: "caído" } }, { status: 503 });
  await runReminders(NOON);
  reply = () => Response.json({ error: { message: "número inválido", code: 131026 } }, { status: 400 });
  await runReminders(NOON);
  await runReminders(NOON);
  expect(sent).toHaveLength(2);
  const [message] = await db.select().from(messages);
  expect(message).toMatchObject({ status: "failed", attempts: 2, error: "número inválido (código 131026)" });
});

it("sin credenciales simula, y al conectarlas envía de verdad", async () => {
  vi.stubEnv("WHATSAPP_TOKEN", "");
  expect(await runReminders(NOON)).toEqual({ sent: 0, simulated: 1, failed: 0 });
  vi.stubEnv("WHATSAPP_TOKEN", "test");
  expect(await runReminders(NOON)).toEqual({ sent: 1, simulated: 0, failed: 0 });
});

it("el paciente confirma y después cancela con los botones", async () => {
  await runReminders(NOON);
  await press("CONFIRMAR");
  expect(await status()).toBe("confirmed");
  await press("CONFIRMAR"); // Meta reintenta el mismo aviso
  expect(sent).toHaveLength(2);
  await press("CANCELAR", "in.2");
  expect(await status()).toBe("cancelled");
  await press("CONFIRMAR", "in.3");
  expect(await status()).toBe("cancelled");
  expect(sent.at(-1)?.text?.body).toContain("ya no está vigente");
});

it("un botón viejo no toca un turno reprogramado", async () => {
  await runReminders(NOON);
  const startsAt = toInstant("2026-03-12", "10:00");
  await db.update(appointments).set({ startsAt, endsAt: new Date(startsAt.getTime() + 1_800_000) });
  await press("CANCELAR");
  expect(await status()).toBe("pending");
  expect(sent.at(-1)?.text?.body).toContain("cambió de horario");
});

it("el estado de entrega no retrocede", async () => {
  await runReminders(NOON);
  const update = (value: string) =>
    handleWebhook({ entry: [{ changes: [{ field: "messages", value: { statuses: [{ id: "wamid.1", status: value }] } }] }] });
  await update("read");
  await update("delivered");
  expect((await db.select().from(messages))[0].status).toBe("read");
});

it("el webhook exige la firma de Meta", async () => {
  const body = JSON.stringify({ entry: [] });
  const call = (signature: string) =>
    POST(new Request("http://localhost/api/whatsapp", { method: "POST", body, headers: { "x-hub-signature-256": signature } }));
  expect((await call("sha256=00")).status).toBe(401);
  const valid = createHmac("sha256", "secreto").update(body).digest("hex");
  expect((await call(`sha256=${valid}`)).status).toBe(200);
});

it("la base impide turnos superpuestos del mismo profesional", async () => {
  const [{ patientId, professionalId }] = await db.select().from(appointments);
  await expect(book(new Date(START.getTime() + 900_000), patientId, professionalId)).rejects.toThrow();
  await book(new Date(START.getTime() + 1_800_000), patientId, professionalId); // contiguo: permitido
  await db.update(appointments).set({ status: "cancelled" });
  await book(START, patientId, professionalId); // el horario cancelado vuelve a estar libre
});

it("acorta agendas muy largas", () => {
  const items = Array.from({ length: 60 }, () => ({ time: "10:00", name: "Nombre Apellido Largo" }));
  const text = summaryList(items);
  expect(text.length).toBeLessThan(730);
  expect(text).toMatch(/ y \d+ más$/);
});
