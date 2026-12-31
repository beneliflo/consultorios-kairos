import { and, count, desc, eq, gt, inArray } from "drizzle-orm";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-dialog";
import { Empty, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { appointments, messages, patients, professionals } from "@/db/schema";
import { getAppointments, getProfessionals, toViews, type AppointmentView } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { addDays, dateKey, dayRange, longDay, timeKey } from "@/lib/time";

function summary(views: AppointmentView[]) {
  const active = views.filter((v) => v.status !== "cancelled");
  if (!active.length) return "Sin turnos";
  const pending = active.filter((v) => v.status === "pending").length;
  return `${active.length === 1 ? "1 turno" : `${active.length} turnos`}, ${pending ? `${pending} sin confirmar` : "todos confirmados"}`;
}

export default async function TodayPage() {
  const user = await requireUser();
  const now = new Date();
  const today = dateKey(now);
  const tomorrow = addDays(today, 1);
  const twoDaysAgo = new Date(now.getTime() - 48 * 3_600_000);
  const range = dayRange(today, 2);
  const db = await getDb();

  const [rows, team, cancelled, [failed]] = await Promise.all([
    getAppointments(range.from, range.to),
    getProfessionals(),
    db
      .select({ id: appointments.id, startsAt: appointments.startsAt, firstName: patients.firstName, lastName: patients.lastName, professional: professionals.name })
      .from(appointments)
      .innerJoin(patients, eq(patients.id, appointments.patientId))
      .innerJoin(professionals, eq(professionals.id, appointments.professionalId))
      .where(
        and(
          eq(appointments.status, "cancelled"),
          eq(appointments.statusBy, "patient"),
          gt(appointments.statusAt, twoDaysAgo),
          gt(appointments.startsAt, now),
        ),
      )
      .orderBy(desc(appointments.statusAt)),
    db
      .select({ total: count() })
      .from(messages)
      .where(and(eq(messages.status, "failed"), gt(messages.createdAt, twoDaysAgo), inArray(messages.kind, ["patient_reminder", "professional_summary"]))),
  ]);
  const views = await toViews(rows);
  const options = team.map(({ id, name, slotMinutes }) => ({ id, name, slotMinutes }));

  return (
    <>
      <PageHeader title={`Hola, ${user.name}`} detail={<span className="inline-block first-letter:uppercase">{longDay(today)}</span>}>
        <Link href="/agenda" className="btn btn-primary">
          Ver agenda
        </Link>
      </PageHeader>

      {(cancelled.length > 0 || failed.total > 0) && (
        <div className="mb-6 space-y-2">
          {cancelled.map((c) => (
            <p key={c.id} className="bg-warn-soft text-warn rounded-md px-4 py-2.5 text-sm">
              <strong>
                {c.firstName} {c.lastName}
              </strong>{" "}
              canceló por WhatsApp su turno del {longDay(dateKey(c.startsAt))} a las {timeKey(c.startsAt)} con {c.professional}. El horario quedó libre.
            </p>
          ))}
          {failed.total > 0 && (
            <p className="bg-danger-soft text-danger rounded-md px-4 py-2.5 text-sm">
              {failed.total === 1 ? "Un mensaje no se pudo entregar" : `${failed.total} mensajes no se pudieron entregar`} en los últimos dos días.{" "}
              <Link href="/recordatorios" className="font-semibold underline">
                Ver cuáles
              </Link>
            </p>
          )}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {[
          { day: today, title: "Hoy", empty: "No hay turnos para hoy." },
          { day: tomorrow, title: "Mañana", empty: "Todavía no hay turnos para mañana." },
        ].map(({ day, title, empty }) => {
          const list = views.filter((v) => v.day === day);
          return (
            <section key={day} className="panel overflow-hidden">
              <div className="border-line flex items-baseline justify-between gap-3 border-b px-5 py-3.5">
                <h2 className="font-bold">{title}</h2>
                <span className="text-muted text-sm">{summary(list)}</span>
              </div>
              {list.length ? <AppointmentList appointments={list} professionals={options} today={today} /> : <Empty>{empty}</Empty>}
            </section>
          );
        })}
      </div>
    </>
  );
}
