import { ChevronLeft, ChevronRight } from "lucide-react";
import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { AgendaBoard, type BoardColumn } from "@/components/agenda-board";
import type { Draft } from "@/components/appointment-form";
import { Empty, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { patients } from "@/db/schema";
import { getAppointments, getBlocks, getProfessionals, getWorkingHours, toViews } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { addDays, dateKey, dayRange, formatDay, isDateKey, longDay, minutesWithin, startOfWeek, toMinutes, weekday } from "@/lib/time";

export const metadata: Metadata = { title: "Agenda" };

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  await requireUser();
  const params = await searchParams;
  const today = dateKey(new Date());
  const day = isDateKey(params.fecha) ? params.fecha : today;
  const professionals = await getProfessionals();
  if (!professionals.length) {
    return (
      <>
        <PageHeader title="Agenda" />
        <div className="panel">
          <Empty>
            Para dar turnos primero hay que{" "}
            <Link href="/profesionales/nuevo" className="text-brand font-semibold underline">
              cargar un profesional
            </Link>{" "}
            con sus horarios.
          </Empty>
        </div>
      </>
    );
  }

  const chosen = professionals.find((p) => p.id === params.prof);
  // Con un solo profesional, o al elegir uno, se ve la semana. Si no, el día de todos.
  const weekOf = chosen ?? (professionals.length === 1 ? professionals[0] : undefined);
  const start = weekOf ? startOfWeek(day) : day;
  const span = weekOf ? 7 : 1;
  const { from, to } = dayRange(start, span);

  const [rows, blocks, hours] = await Promise.all([
    getAppointments(from, to, weekOf?.id),
    getBlocks(from, to, weekOf?.id),
    getWorkingHours(professionals.map((p) => p.id)),
  ]);
  const views = await toViews(rows);

  const column = (professionalId: string, date: string, title: string, subtitle: string): BoardColumn => ({
    key: `${professionalId}-${date}`,
    title,
    subtitle,
    day: date,
    professionalId,
    working: hours
      .filter((h) => h.professionalId === professionalId && h.weekday === weekday(date))
      .map((h) => ({ start: toMinutes(h.startTime), end: toMinutes(h.endTime) })),
    blocks: blocks
      .filter((b) => !b.professionalId || b.professionalId === professionalId)
      .map((b) => ({ id: b.id, reason: b.reason, start: minutesWithin(b.startsAt, date), end: minutesWithin(b.endsAt, date) }))
      .filter((b) => b.end > b.start),
    appointments: views.filter((v) => v.professional.id === professionalId && v.day === date),
  });

  const columns = weekOf
    ? Array.from({ length: 7 }, (_, i) => addDays(start, i))
        .map((date) => column(weekOf.id, date, formatDay(date, { weekday: "short", day: "numeric" }), date === today ? "Hoy" : ""))
        // El fin de semana sólo ocupa lugar si se atiende o hay turnos.
        .filter((c) => ![0, 6].includes(weekday(c.day)) || c.working.length || c.appointments.length)
    : professionals.map((p) => column(p.id, day, p.name, p.specialty));

  const starts = columns.flatMap((c) => [...c.working, ...c.appointments].map((r) => r.start));
  const ends = columns.flatMap((c) => [...c.working, ...c.appointments].map((r) => r.end));
  const gridFrom = Math.floor(Math.min(540, ...starts) / 60) * 60;
  const gridTo = Math.ceil(Math.max(1080, ...ends) / 60) * 60;

  const href = (date: string, professionalId = chosen?.id) =>
    `/agenda?fecha=${date}${professionalId ? `&prof=${professionalId}` : ""}`;

  let initialDraft: Draft | undefined;
  if (z.uuid().safeParse(params.paciente).success) {
    const db = await getDb();
    const [patient] = await db.select().from(patients).where(eq(patients.id, String(params.paciente)));
    if (patient) {
      const { id, firstName, lastName, dni } = patient;
      initialDraft = {
        professionalId: (weekOf ?? professionals[0]).id,
        day: day < today ? today : day,
        patient: { id, firstName, lastName, dni },
      };
    }
  }

  const period = weekOf
    ? `${formatDay(start, { day: "numeric", month: "short" })} al ${formatDay(addDays(start, 6), { day: "numeric", month: "short", year: "numeric" })}`
    : longDay(day);

  return (
    <>
      <PageHeader title="Agenda" detail={<span className="inline-block first-letter:uppercase">{period}</span>}>
        <Link href={href(addDays(day, -span))} className="btn btn-secondary px-2.5" aria-label={weekOf ? "Semana anterior" : "Día anterior"}>
          <ChevronLeft className="size-5" />
        </Link>
        <Link href={href(today)} className="btn btn-secondary">
          Hoy
        </Link>
        <Link href={href(addDays(day, span))} className="btn btn-secondary px-2.5" aria-label={weekOf ? "Semana siguiente" : "Día siguiente"}>
          <ChevronRight className="size-5" />
        </Link>
      </PageHeader>

      {professionals.length > 1 && (
        <nav className="mb-4 flex gap-1.5 overflow-x-auto pb-1" aria-label="Profesional">
          <Tab href={`/agenda?fecha=${day}`} active={!chosen}>
            Todos, por día
          </Tab>
          {professionals.map((p) => (
            <Tab key={p.id} href={href(day, p.id)} active={chosen?.id === p.id}>
              <span className="size-2.5 rounded-full" style={{ background: p.color }} aria-hidden />
              {p.name}
            </Tab>
          ))}
        </nav>
      )}

      <AgendaBoard
        key={initialDraft?.patient?.id}
        columns={columns}
        from={gridFrom}
        to={gridTo}
        professionals={professionals.map(({ id, name, slotMinutes }) => ({ id, name, slotMinutes }))}
        today={today}
        initialDraft={initialDraft}
      />
    </>
  );
}

const Tab = ({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) => (
  <Link
    href={href}
    aria-current={active ? "page" : undefined}
    className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-semibold ${
      active ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-ink"
    }`}
  >
    {children}
  </Link>
);
