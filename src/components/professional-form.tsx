"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { saveProfessional } from "@/app/(app)/profesionales/actions";
import type { Professional } from "@/db/schema";
import { formatPhone } from "@/lib/phone";
import { ActionForm } from "./action-form";
import { Check, Field } from "./ui";

type Hour = { weekday: number; startTime: string; endTime: string };
const DAYS = [
  [1, "Lunes"],
  [2, "Martes"],
  [3, "Miércoles"],
  [4, "Jueves"],
  [5, "Viernes"],
  [6, "Sábado"],
  [0, "Domingo"],
] as const;
// Todos contrastan con texto blanco.
const COLORS = ["#1f6f78", "#8a5a9e", "#9a4b3c", "#3f6b2f", "#35589c", "#8a6414", "#a03e6b", "#4a5a66"];

export function ProfessionalForm({ professional, hours: initial = [] }: { professional?: Professional; hours?: Hour[] }) {
  const [hours, setHours] = useState<(Hour & { key: number })[]>(initial.map((h, key) => ({ ...h, key })));
  const [nextKey, setNextKey] = useState(initial.length);
  const update = (key: number, patch: Partial<Hour>) => setHours(hours.map((h) => (h.key === key ? { ...h, ...patch } : h)));
  const add = (weekday: number) => {
    const last = hours.filter((h) => h.weekday === weekday).at(-1);
    setHours([...hours, { weekday, key: nextKey, startTime: last ? "" : "09:00", endTime: last ? "" : "17:00" }]);
    setNextKey(nextKey + 1);
  };

  return (
    <ActionForm
      action={(data) => {
        data.set("hours", JSON.stringify(hours.map(({ weekday, startTime, endTime }) => ({ weekday, startTime, endTime }))));
        return saveProfessional(professional?.id ?? null, data);
      }}
      submitLabel={professional ? "Guardar cambios" : "Crear profesional"}
      className="space-y-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" hint="Como lo va a ver el paciente en el mensaje.">
          <input className="input" name="name" defaultValue={professional?.name} placeholder="Dra. Laura Méndez" required maxLength={120} />
        </Field>
        <Field label="Especialidad">
          <input className="input" name="specialty" defaultValue={professional?.specialty} maxLength={120} />
        </Field>
        <Field label="Celular" hint="Ahí recibe su agenda por WhatsApp.">
          <input className="input" type="tel" name="phone" defaultValue={formatPhone(professional?.phone ?? null)} placeholder="11 2345-6789" />
        </Field>
        <Field label="Duración del turno (minutos)">
          <input className="input" type="number" name="slotMinutes" min={5} max={240} step={5} defaultValue={professional?.slotMinutes ?? 30} required />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Color en la agenda</legend>
        <div className="flex flex-wrap gap-2.5">
          {COLORS.map((color, i) => (
            <input
              key={color}
              type="radio"
              name="color"
              value={color}
              aria-label={`Color ${i + 1}`}
              defaultChecked={(professional?.color ?? COLORS[0]) === color}
              className="checked:ring-ink size-8 cursor-pointer appearance-none rounded-full ring-offset-2 checked:ring-2"
              style={{ background: color }}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Horarios de atención</legend>
        <div className="divide-line divide-y">
          {DAYS.map(([weekday, label]) => {
            const list = hours.filter((h) => h.weekday === weekday);
            return (
              <div key={weekday} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-2.5">
                <span className="w-20 pt-2.5 text-sm font-semibold">{label}</span>
                <div className="flex-1 space-y-2">
                  {!list.length && <p className="text-muted pt-2.5 text-sm">No atiende</p>}
                  {list.map((h) => (
                    <div key={h.key} className="flex items-center gap-2">
                      <input type="time" className="input w-28" aria-label={`${label}, desde`} value={h.startTime} onChange={(e) => update(h.key, { startTime: e.target.value })} required />
                      <span className="text-muted text-sm">a</span>
                      <input type="time" className="input w-28" aria-label={`${label}, hasta`} value={h.endTime} onChange={(e) => update(h.key, { endTime: e.target.value })} required />
                      <button type="button" className="text-muted hover:text-danger flex size-10 items-center justify-center" onClick={() => setHours(hours.filter((x) => x.key !== h.key))} aria-label={`Quitar horario del ${label.toLowerCase()}`}>
                        <X className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="text-brand flex min-h-10 items-center gap-1 text-sm font-semibold hover:underline" onClick={() => add(weekday)} aria-label={`Agregar horario el ${label.toLowerCase()}`}>
                  <Plus className="size-4" /> Agregar
                </button>
              </div>
            );
          })}
        </div>
      </fieldset>

      <Check name="dailySummary" label="Mandarle su agenda por WhatsApp" defaultChecked={professional?.dailySummary ?? true} />
    </ActionForm>
  );
}
