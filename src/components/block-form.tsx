"use client";

import { useState } from "react";
import { createBlock } from "@/app/(app)/bloqueos/actions";
import { ActionForm } from "./action-form";
import { Field } from "./ui";

export function BlockForm({ professionals, today }: { professionals: { id: string; name: string }[]; today: string }) {
  const [allDay, setAllDay] = useState(true);
  const [fromDay, setFromDay] = useState(today);
  const [toDay, setToDay] = useState("");
  const [conflicts, setConflicts] = useState<string[]>([]);

  return (
    <>
      <ActionForm
        action={async (data) => {
          setConflicts([]);
          const result = await createBlock(data);
          setConflicts(result.conflicts ?? []);
          return result;
        }}
        submitLabel="Bloquear"
      >
        <Field label="A quién">
          <select className="input" name="professionalId" defaultValue="">
            <option value="">Todo el consultorio</option>
            {professionals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Desde">
            <input className="input" type="date" name="fromDay" min={today} value={fromDay} onChange={(e) => setFromDay(e.target.value)} required />
          </Field>
          <Field label="Hasta" hint="Vacío: un solo día.">
            <input className="input" type="date" name="toDay" min={fromDay} value={toDay} onChange={(e) => setToDay(e.target.value)} />
          </Field>
        </div>
        <label className="flex items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" name="allDay" className="accent-brand size-4" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          Todo el día
        </label>
        {!allDay && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Desde las">
              <input className="input" type="time" name="fromTime" required />
            </Field>
            <Field label="Hasta las">
              <input className="input" type="time" name="toTime" required />
            </Field>
          </div>
        )}
        <Field label="Motivo (opcional)">
          <input className="input" name="reason" maxLength={120} placeholder="Vacaciones, feriado, congreso…" />
        </Field>
      </ActionForm>
      {conflicts.length > 0 && (
        <div className="bg-warn-soft text-warn mt-4 rounded-md px-4 py-3 text-sm">
          <p className="font-semibold">
            {conflicts.length === 1 ? "Queda 1 turno ya dado" : `Quedan ${conflicts.length} turnos ya dados`} en esas fechas. Reprogramalos o cancelalos desde la agenda:
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {conflicts.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
