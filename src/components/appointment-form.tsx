"use client";

import { useEffect, useState } from "react";
import { loadSlots, saveAppointment, searchPatients } from "@/app/(app)/agenda/actions";
import { ActionForm } from "./action-form";
import { Check, Field } from "./ui";

export type ProfessionalOption = { id: string; name: string; slotMinutes: number };
export type PatientOption = { id: string; firstName: string; lastName: string; dni: string | null };
export type Draft = {
  appointmentId?: string;
  professionalId: string;
  day: string;
  time?: string;
  duration?: number;
  reason?: string;
  patient?: PatientOption;
};

const DURATIONS = [10, 15, 20, 30, 40, 45, 50, 60, 75, 90, 120];

export function AppointmentForm({
  draft,
  professionals,
  today,
  onDone,
}: {
  draft: Draft;
  professionals: ProfessionalOption[];
  today: string;
  onDone: () => void;
}) {
  const [professionalId, setProfessionalId] = useState(draft.professionalId);
  const slotMinutes = professionals.find((p) => p.id === professionalId)?.slotMinutes ?? 30;
  const [duration, setDuration] = useState(draft.duration ?? slotMinutes);
  const [day, setDay] = useState(draft.day);
  const [time, setTime] = useState(draft.time ?? "");
  const [manual, setManual] = useState(false);
  const editing = Boolean(draft.appointmentId);

  const slotKey = `${professionalId}|${day}|${duration}`;
  const [loaded, setLoaded] = useState<{ key: string; slots: string[]; message?: string }>();
  useEffect(() => {
    let current = true;
    loadSlots(professionalId, day, duration, draft.appointmentId).then((result) => {
      if (current) setLoaded({ key: slotKey, ...result });
    });
    return () => {
      current = false;
    };
  }, [slotKey, professionalId, day, duration, draft.appointmentId]);
  const available = loaded?.key === slotKey ? loaded : undefined;

  return (
    <ActionForm action={saveAppointment} submitLabel={editing ? "Guardar cambios" : "Dar turno"} onSuccess={onDone}>
      {editing ? (
        <>
          <input type="hidden" name="appointmentId" value={draft.appointmentId} />
          <p className="text-sm">
            Paciente: <strong>{draft.patient && `${draft.patient.lastName}, ${draft.patient.firstName}`}</strong>
          </p>
        </>
      ) : (
        <PatientPicker initial={draft.patient} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Profesional" className="sm:col-span-2">
          <select
            className="input"
            name="professionalId"
            value={professionalId}
            onChange={(e) => {
              setProfessionalId(e.target.value);
              setDuration(professionals.find((p) => p.id === e.target.value)?.slotMinutes ?? 30);
            }}
          >
            {professionals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Fecha">
          <input className="input" type="date" name="day" min={today} value={day} onChange={(e) => setDay(e.target.value)} required />
        </Field>
        <Field label="Duración">
          <select className="input" name="duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {[...new Set([...DURATIONS, slotMinutes, duration])]
              .sort((a, b) => a - b)
              .map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Horario</legend>
        {manual ? (
          <div className="space-y-3">
            <input className="input max-w-36" type="time" name="time" aria-label="Horario" value={time} onChange={(e) => setTime(e.target.value)} required />
            <Check name="outsideHours" label="Permitir fuera del horario de atención" />
          </div>
        ) : !available ? (
          <p className="text-muted py-2 text-sm">Buscando horarios libres…</p>
        ) : available.slots.length ? (
          <div className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto p-0.5 sm:grid-cols-6">
            {available.slots.map((slot) => (
              <label
                key={slot}
                className="border-line has-checked:border-brand has-checked:bg-brand has-focus-visible:outline-brand flex min-h-10 cursor-pointer items-center justify-center rounded-md border text-sm font-semibold has-checked:text-white has-focus-visible:outline-2"
              >
                <input type="radio" name="time" value={slot} checked={time === slot} onChange={() => setTime(slot)} className="sr-only" />
                {slot}
              </label>
            ))}
          </div>
        ) : (
          <p className="bg-warn-soft text-warn rounded-md px-3 py-2 text-sm">{available.message}</p>
        )}
        <button type="button" className="text-brand mt-2 min-h-8 text-sm font-semibold underline-offset-2 hover:underline" onClick={() => setManual(!manual)}>
          {manual ? "Ver horarios libres" : "Escribir otro horario"}
        </button>
      </fieldset>

      <Field label="Motivo (opcional)">
        <input className="input" name="reason" defaultValue={draft.reason} maxLength={300} placeholder="Primera consulta, control…" />
      </Field>
    </ActionForm>
  );
}

function PatientPicker({ initial }: { initial?: PatientOption }) {
  const [selected, setSelected] = useState(initial);
  const [isNew, setIsNew] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientOption[]>();

  useEffect(() => {
    if (selected || isNew) return;
    let current = true;
    const timer = setTimeout(() => {
      searchPatients(query).then((found) => {
        if (current) setResults(found);
      });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, selected, isNew]);

  if (selected) {
    return (
      <div className="bg-brand-soft flex items-center justify-between gap-3 rounded-md px-3 py-1.5 text-sm">
        <input type="hidden" name="patientId" value={selected.id} />
        <span>
          Paciente: <strong>{selected.lastName}, {selected.firstName}</strong>
        </span>
        <button type="button" className="text-brand min-h-8 font-semibold hover:underline" onClick={() => setSelected(undefined)}>
          Cambiar
        </button>
      </div>
    );
  }

  if (isNew) {
    return (
      <fieldset className="bg-ground space-y-3 rounded-md p-4">
        <legend className="sr-only">Paciente nuevo</legend>
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold">Paciente nuevo</span>
          <button type="button" className="text-brand min-h-8 text-sm font-semibold hover:underline" onClick={() => setIsNew(false)}>
            Buscar uno existente
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre">
            <input className="input" name="firstName" required maxLength={120} autoFocus />
          </Field>
          <Field label="Apellido">
            <input className="input" name="lastName" required maxLength={120} />
          </Field>
          <Field label="Celular" className="sm:col-span-2">
            <input className="input" name="phone" type="tel" placeholder="11 2345-6789" />
          </Field>
        </div>
        <Check name="whatsappOptIn" label="Acepta recibir recordatorios por WhatsApp" />
      </fieldset>
    );
  }

  return (
    <div>
      <Field label="Paciente">
        <input
          className="input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder="Buscar por apellido, nombre o DNI"
          autoComplete="off"
          autoFocus
        />
      </Field>
      <ul className="border-line divide-line mt-1.5 max-h-40 divide-y overflow-y-auto rounded-md border empty:hidden">
        {results?.map((p) => (
          <li key={p.id}>
            <button type="button" className="hover:bg-ground flex min-h-10 w-full items-center justify-between gap-3 px-3 text-left text-sm" onClick={() => setSelected(p)}>
              <span className="font-semibold">{p.lastName}, {p.firstName}</span>
              {p.dni && <span className="text-muted">DNI {p.dni}</span>}
            </button>
          </li>
        ))}
        {results?.length === 0 && <li className="text-muted px-3 py-2.5 text-sm">Nadie coincide con esa búsqueda.</li>}
      </ul>
      <button type="button" className="text-brand mt-1 min-h-8 text-sm font-semibold hover:underline" onClick={() => setIsNew(true)}>
        + Paciente nuevo
      </button>
    </div>
  );
}
