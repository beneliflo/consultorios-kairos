"use client";

import { Check as CheckIcon, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { remindNow, setStatus } from "@/app/(app)/agenda/actions";
import type { AppointmentView } from "@/lib/agenda";
import { formatPhone } from "@/lib/phone";
import { longDay } from "@/lib/time";
import { ActionButton, Feedback, type ActionState } from "./action-form";
import { AppointmentForm, type Draft, type ProfessionalOption } from "./appointment-form";
import { Dialog } from "./dialog";
import { MESSAGE_STATUS, StatusBadge } from "./ui";

export function NewAppointmentDialog(props: {
  draft: Draft;
  professionals: ProfessionalOption[];
  today: string;
  onClose: () => void;
}) {
  return (
    <Dialog title="Nuevo turno" onClose={props.onClose}>
      <AppointmentForm draft={props.draft} professionals={props.professionals} today={props.today} onDone={props.onClose} />
    </Dialog>
  );
}

export function AppointmentDialog({
  appointment: a,
  professionals,
  today,
  onClose,
}: {
  appointment: AppointmentView;
  professionals: ProfessionalOption[];
  today: string;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();
  const open = a.status === "pending" || a.status === "confirmed";

  const change = (status: AppointmentView["status"], label: string, className = "btn-secondary") => (
    <button
      type="button"
      className={`btn ${className}`}
      disabled={pending}
      onClick={() => {
        if (status === "cancelled" && !window.confirm("¿Cancelar este turno? El horario queda libre.")) return;
        startTransition(async () => setState(await setStatus(a.id, status)));
      }}
    >
      {label}
    </button>
  );

  if (editing) {
    return (
      <Dialog key="edit" title="Reprogramar turno" onClose={onClose}>
        <AppointmentForm
          draft={{
            appointmentId: a.id,
            professionalId: a.professional.id,
            day: a.day,
            time: a.time,
            duration: a.end - a.start,
            reason: a.reason,
            patient: a.patient,
          }}
          professionals={professionals}
          today={today}
          onDone={onClose}
        />
      </Dialog>
    );
  }

  return (
    <Dialog key="detail" title={`${a.patient.firstName} ${a.patient.lastName}`} onClose={onClose}>
      <div className="space-y-5">
        <div>
          <p className="font-semibold first-letter:uppercase">
            {longDay(a.day)}, {a.time} h
          </p>
          <p className="text-muted text-sm">
            {a.end - a.start} min con {a.professional.name}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={a.status} />
            {a.statusBy === "patient" && <span className="text-muted">Lo respondió el paciente por WhatsApp</span>}
          </div>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {a.reason && <Row label="Motivo">{a.reason}</Row>}
          <Row label="Celular">{a.patient.phone ? formatPhone(a.patient.phone) : "Sin cargar"}</Row>
          {a.patient.insurance && <Row label="Cobertura">{a.patient.insurance}</Row>}
          <Row label="Recordatorio">
            {a.reminder ? MESSAGE_STATUS[a.reminder].label : a.patient.whatsappOptIn ? "Todavía no se envió" : "No aceptó WhatsApp"}
          </Row>
        </dl>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {a.status === "pending" && !a.past && change("confirmed", "Confirmar", "btn-primary")}
            {open && a.past && change("attended", "Atendido", "btn-primary")}
            {open && a.past && change("no_show", "Ausente")}
            {open && (
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
                Reprogramar
              </button>
            )}
            {open && change("cancelled", "Cancelar turno", "btn-danger")}
            {!open && change("pending", "Volver a sin confirmar")}
          </div>
          <Feedback state={state} />
          {open && !a.past && a.patient.phone && a.patient.whatsappOptIn && (
            <ActionButton action={remindNow.bind(null, a.id)} label="Enviar recordatorio ahora" />
          )}
        </div>

        <Link href={`/pacientes/${a.patient.id}`} className="text-brand inline-block text-sm font-semibold hover:underline">
          Ver ficha del paciente
        </Link>
      </div>
    </Dialog>
  );
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <>
    <dt className="text-muted">{label}</dt>
    <dd>{children}</dd>
  </>
);

/** Lista de turnos de un día; al tocar uno se abre el detalle. */
export function AppointmentList({
  appointments,
  professionals,
  today,
}: {
  appointments: AppointmentView[];
  professionals: ProfessionalOption[];
  today: string;
}) {
  const [openId, setOpenId] = useState<string>();
  const selected = appointments.find((a) => a.id === openId);
  return (
    <>
      <ul className="divide-line divide-y">
        {appointments.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => setOpenId(a.id)}
              className={`hover:bg-ground flex w-full items-center gap-3 px-4 py-3 text-left sm:gap-4 sm:px-5 ${a.status === "cancelled" ? "text-muted" : ""}`}
            >
              <span className="w-14 shrink-0 text-lg font-bold">{a.time}</span>
              <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: a.professional.color }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={`block font-semibold ${a.status === "cancelled" ? "line-through" : ""}`}>
                  {a.patient.firstName} {a.patient.lastName}
                </span>
                <span className="text-muted block truncate text-sm">
                  {[a.professional.name, a.reason].filter(Boolean).join(" · ")}
                </span>
              </span>
              {a.reminder && a.reminder !== "failed" && (
                <span title={`Recordatorio: ${MESSAGE_STATUS[a.reminder].label.toLowerCase()}`} className="text-muted hidden sm:block">
                  {a.reminder === "read" ? <CheckIcon className="size-4" /> : <MessageCircle className="size-4" />}
                </span>
              )}
              <StatusBadge status={a.status} />
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <AppointmentDialog appointment={selected} professionals={professionals} today={today} onClose={() => setOpenId(undefined)} />
      )}
    </>
  );
}
