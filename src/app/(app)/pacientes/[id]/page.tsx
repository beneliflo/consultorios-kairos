import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-form";
import { PatientForm } from "@/components/patient-form";
import { Empty, PageHeader, Section, StatusBadge } from "@/components/ui";
import { getDb } from "@/db";
import { appointments, patients, professionals } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { dateKey, shortDay, timeKey } from "@/lib/time";
import { setArchived } from "../actions";

export const metadata: Metadata = { title: "Ficha del paciente" };

export default async function PatientPage({ params }: PageProps<"/pacientes/[id]">) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await getDb();
  const [[patient], history] = await Promise.all([
    db.select().from(patients).where(eq(patients.id, id)),
    db
      .select({ appointment: appointments, professional: professionals.name })
      .from(appointments)
      .innerJoin(professionals, eq(professionals.id, appointments.professionalId))
      .where(eq(appointments.patientId, id))
      .orderBy(desc(appointments.startsAt))
      .limit(100),
  ]);
  if (!patient) notFound();
  const absences = history.filter((h) => h.appointment.status === "no_show").length;

  return (
    <>
      <PageHeader title={`${patient.firstName} ${patient.lastName}`} detail={patient.archivedAt ? "Paciente archivado" : undefined}>
        <ActionButton
          action={setArchived.bind(null, patient.id, !patient.archivedAt)}
          label={patient.archivedAt ? "Reactivar" : "Archivar"}
          confirm={patient.archivedAt ? undefined : "¿Archivar este paciente? No aparece más en las búsquedas, pero se conserva su historial."}
        />
        {!patient.archivedAt && (
          <Link href={`/agenda?paciente=${patient.id}`} className="btn btn-primary">
            Dar turno
          </Link>
        )}
      </PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        <Section title="Datos">
          <PatientForm patient={patient} />
        </Section>
        <section className="panel overflow-hidden">
          <div className="border-line flex items-baseline justify-between border-b px-5 py-3.5">
            <h2 className="font-bold">Turnos</h2>
            {absences > 0 && <span className="text-danger text-sm">{absences === 1 ? "1 ausencia" : `${absences} ausencias`}</span>}
          </div>
          {history.length ? (
            <ul className="divide-line divide-y">
              {history.map(({ appointment: a, professional }) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <Link href={`/agenda?fecha=${dateKey(a.startsAt)}`} className="font-semibold hover:underline">
                      {shortDay(dateKey(a.startsAt))}, {timeKey(a.startsAt)}
                    </Link>
                    <p className="text-muted truncate">{[professional, a.reason].filter(Boolean).join(" · ")}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Todavía no tuvo turnos.</Empty>
          )}
        </section>
      </div>
    </>
  );
}
