import { fromMinutes, toMinutes } from "./time";

export type MinuteRange = { start: number; end: number };

export const overlaps = (a: MinuteRange, b: MinuteRange) => a.start < b.end && b.start < a.end;

/** Horarios de inicio libres dentro de un día, en "HH:MM". */
export function freeSlots(options: {
  working: { startTime: string; endTime: string }[];
  busy: MinuteRange[];
  duration: number;
  step: number;
  /** Descarta los horarios anteriores a este minuto (para el día de hoy). */
  notBefore?: number;
}): string[] {
  const { working, busy, duration, step, notBefore = 0 } = options;
  if (duration <= 0 || step <= 0) return [];
  const slots = new Set<number>();
  for (const w of working) {
    const end = toMinutes(w.endTime);
    for (let start = toMinutes(w.startTime); start + duration <= end; start += step) {
      if (start < notBefore) continue;
      if (busy.some((b) => overlaps({ start, end: start + duration }, b))) continue;
      slots.add(start);
    }
  }
  return [...slots].sort((a, b) => a - b).map(fromMinutes);
}

export function isWithinWorkingHours(
  range: MinuteRange,
  working: { startTime: string; endTime: string }[],
): boolean {
  return working.some(
    (w) => range.start >= toMinutes(w.startTime) && range.end <= toMinutes(w.endTime),
  );
}
