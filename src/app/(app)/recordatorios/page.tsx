import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-form";
import { Badge, Empty, MESSAGE_STATUS, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { messages, type Message } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";
import { getSettings } from "@/lib/reminders";
import { dateKey, shortDay, timeKey } from "@/lib/time";
import { isLive } from "@/lib/whatsapp";
import { runNow } from "./actions";

export const metadata: Metadata = { title: "Recordatorios" };

const KIND: Record<Message["kind"], string> = {
  patient_reminder: "Recordatorio al paciente",
  professional_summary: "Agenda al profesional",
  auto_reply: "Respuesta automática",
};

export default async function RemindersPage() {
  await requireUser();
  const db = await getDb();
  const [config, log] = await Promise.all([
    getSettings(),
    db.select().from(messages).orderBy(desc(messages.createdAt)).limit(100),
  ]);
  const live = isLive();

  return (
    <>
      <PageHeader title="Recordatorios" detail="El sistema revisa cada 15 minutos qué mensajes corresponde mandar.">
        <ActionButton action={runNow} label="Revisar ahora" />
      </PageHeader>

      {!live && (
        <p className="bg-warn-soft text-warn mb-6 rounded-md px-4 py-3 text-sm">
          <strong>WhatsApp todavía no está conectado.</strong> Los mensajes se registran como simulados y no le llegan a nadie. En el README están los pasos para conectarlo.
        </p>
      )}

      <dl className="panel divide-line mb-6 grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-4 text-sm">
          <dt className="font-bold">A cada paciente</dt>
          <dd className="text-muted mt-1">
            {config.patientReminders
              ? `${config.reminderHours} horas antes del turno, entre las 8 y las 21 h, con botones para confirmar o cancelar.`
              : "Desactivado."}
          </dd>
        </div>
        <div className="px-5 py-4 text-sm">
          <dt className="font-bold">A cada profesional</dt>
          <dd className="text-muted mt-1">
            {config.summaryDay === "day_before"
              ? `La agenda del día siguiente, a las ${config.summaryTime.slice(0, 5)} h.`
              : `La agenda del día, a las ${config.summaryTime.slice(0, 5)} h.`}{" "}
            Si no tiene turnos, no se manda nada.
          </dd>
        </div>
      </dl>

      <section className="panel overflow-hidden">
        <h2 className="border-line border-b px-5 py-3.5 font-bold">Últimos mensajes</h2>
        {log.length ? (
          <ul className="divide-line divide-y">
            {log.map((m) => (
              <li key={m.id} className="grid gap-x-6 gap-y-1 px-5 py-3.5 text-sm md:grid-cols-[13rem_1fr_auto]">
                <div>
                  <p className="font-semibold">{m.recipientName}</p>
                  <p className="text-muted">{formatPhone(m.recipientPhone)}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted text-xs">
                    {KIND[m.kind]} · {shortDay(dateKey(m.createdAt))} {timeKey(m.createdAt)}
                  </p>
                  <p className="mt-0.5">{m.body}</p>
                  {m.error && <p className="text-danger mt-1">{m.error}</p>}
                </div>
                <div>
                  <Badge tone={MESSAGE_STATUS[m.status].tone}>{MESSAGE_STATUS[m.status].label}</Badge>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>
            Todavía no se mandó ningún mensaje. Se envían solos cuando hay{" "}
            <Link href="/agenda" className="text-brand font-semibold underline">
              turnos próximos
            </Link>
            .
          </Empty>
        )}
      </section>
    </>
  );
}
