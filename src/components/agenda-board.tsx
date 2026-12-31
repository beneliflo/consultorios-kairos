"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { AppointmentView } from "@/lib/agenda";
import { fromMinutes, timeKey, toMinutes } from "@/lib/time";
import { AppointmentDialog, NewAppointmentDialog } from "./appointment-dialog";
import type { Draft, ProfessionalOption } from "./appointment-form";

export type BoardColumn = {
  key: string;
  title: string;
  subtitle: string;
  day: string;
  professionalId: string;
  working: { start: number; end: number }[];
  blocks: { id: string; start: number; end: number; reason: string }[];
  appointments: AppointmentView[];
};

const PX_PER_MINUTE = 1.3;

export function AgendaBoard({
  columns,
  from,
  to,
  professionals,
  today,
  initialDraft,
}: {
  columns: BoardColumn[];
  from: number;
  to: number;
  professionals: ProfessionalOption[];
  today: string;
  initialDraft?: Draft;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [openId, setOpenId] = useState<string>();
  const selected = columns.flatMap((c) => c.appointments).find((a) => a.id === openId);

  const [now, setNow] = useState<number>();
  useEffect(() => {
    const tick = () => setNow(toMinutes(timeKey(new Date())));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const height = (to - from) * PX_PER_MINUTE;
  const y = (minute: number) => (Math.min(Math.max(minute, from), to) - from) * PX_PER_MINUTE;
  const box = (r: { start: number; end: number }) => ({ top: y(r.start), height: y(r.end) - y(r.start) });
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);

  return (
    <>
      <button
        type="button"
        className="btn btn-primary mb-4"
        onClick={() => setDraft({ professionalId: columns[0].professionalId, day: columns.find((c) => c.day >= today)?.day ?? today })}
      >
        <Plus className="size-4" aria-hidden /> Nuevo turno
      </button>

      <div className="panel overflow-x-auto">
        <div className="grid min-w-max" style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(8.5rem, 1fr))` }}>
          <div className="border-line bg-surface sticky left-0 z-20 border-b" />
          {columns.map((c) => (
            <div key={c.key} className="border-line border-b border-l px-3 py-2">
              <p className={`text-sm font-bold first-letter:uppercase ${c.day === today ? "text-brand" : ""}`}>{c.title}</p>
              <p className="text-muted truncate text-xs">{c.subtitle}</p>
            </div>
          ))}

          <div className="bg-surface sticky left-0 z-20" style={{ height }}>
            {hours.map((h) => (
              <span key={h} className="text-muted absolute right-2 text-xs" style={{ top: y(h) + 3 }}>
                {fromMinutes(h)}
              </span>
            ))}
          </div>

          {columns.map((c) => (
            <div
              key={c.key}
              className={`border-line bg-ground relative border-l ${c.day >= today ? "cursor-copy" : ""}`}
              style={{ height }}
              onClick={(e) => {
                if (e.target !== e.currentTarget || c.day < today) return;
                const step = professionals.find((p) => p.id === c.professionalId)?.slotMinutes ?? 30;
                const minute = from + e.nativeEvent.offsetY / PX_PER_MINUTE;
                // Se alinea a la grilla de turnos de esa franja horaria.
                const base = c.working.find((w) => minute >= w.start && minute < w.end)?.start ?? from;
                setDraft({
                  professionalId: c.professionalId,
                  day: c.day,
                  time: fromMinutes(base + Math.floor((minute - base) / step) * step),
                });
              }}
            >
              {c.working.map((w) => (
                <div key={w.start} className="bg-surface pointer-events-none absolute inset-x-0" style={box(w)} />
              ))}
              {hours.map((h) => (
                <div key={h} className="border-line/70 pointer-events-none absolute inset-x-0 border-t" style={{ top: y(h) }} />
              ))}
              {c.blocks.map((b) => (
                <div key={b.id} className="hatched text-muted absolute inset-x-0 overflow-hidden px-2 py-1 text-xs font-semibold" style={box(b)}>
                  Bloqueado{b.reason && `: ${b.reason}`}
                </div>
              ))}
              {c.appointments
                .filter((a) => a.status !== "cancelled")
                .map((a) => (
                  <Chip key={a.id} appointment={a} style={box(a)} onOpen={() => setOpenId(a.id)} />
                ))}
              {c.day === today && now !== undefined && now >= from && now <= to && (
                <div className="bg-now pointer-events-none absolute inset-x-0 z-10 h-0.5" style={{ top: y(now) }}>
                  <span className="bg-now absolute -top-[3px] -left-1 size-2 rounded-full" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {draft && (
        <NewAppointmentDialog
          key={`${draft.professionalId}${draft.day}${draft.time}`}
          draft={draft}
          professionals={professionals}
          today={today}
          onClose={() => setDraft(undefined)}
        />
      )}
      {selected && (
        <AppointmentDialog appointment={selected} professionals={professionals} today={today} onClose={() => setOpenId(undefined)} />
      )}
    </>
  );
}

const CHIP_NOTE: Partial<Record<AppointmentView["status"], string>> = {
  pending: "sin confirmar",
  attended: "atendido",
  no_show: "ausente",
};

function Chip({ appointment: a, style, onOpen }: { appointment: AppointmentView; style: { top: number; height: number }; onOpen: () => void }) {
  const { color } = a.professional;
  // Sin confirmar: sólo contorno. Confirmado: relleno con el color del profesional.
  const solid = a.status === "confirmed";
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`absolute inset-x-1 flex flex-col overflow-hidden rounded-md border px-2 py-0.5 text-left text-xs leading-tight hover:brightness-95 ${
        a.status === "attended" || a.status === "no_show" ? "opacity-70" : ""
      } ${a.status === "pending" ? "border-dashed" : ""}`}
      style={{
        top: style.top + 1,
        height: Math.max(style.height - 2, 20),
        borderColor: color,
        background: solid ? color : "var(--color-surface)",
        color: solid ? "#fff" : "var(--color-ink)",
      }}
    >
      <span className={`block truncate font-bold ${a.status === "no_show" ? "line-through" : ""}`}>
        {a.time} {a.patient.lastName}
      </span>
      {style.height > 34 && <span className="block truncate">{CHIP_NOTE[a.status] ?? a.patient.firstName}</span>}
    </button>
  );
}
