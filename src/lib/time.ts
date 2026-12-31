// Fechas del consultorio. En la base todo se guarda en UTC; acá se convierte
// desde y hacia la hora local del consultorio.
//   dateKey: "2026-03-14"   timeKey: "09:30"

export const TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "America/Argentina/Buenos_Aires";
const LOCALE = "es-AR";

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function parts(date: Date) {
  const out: Record<string, string> = {};
  for (const p of partsFormat.formatToParts(date)) out[p.type] = p.value;
  return out;
}

export function dateKey(date: Date): string {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function timeKey(date: Date): string {
  const p = parts(date);
  return `${p.hour}:${p.minute}`;
}

function offsetMs(date: Date): number {
  const p = parts(date);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function toInstant(day: string, time: string): Date {
  const naive = new Date(`${day}T${time.slice(0, 5)}:00Z`).getTime();
  // Dos pasadas para que también funcione cerca de un cambio de horario.
  const first = naive - offsetMs(new Date(naive));
  return new Date(naive - offsetMs(new Date(first)));
}

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function addDays(day: string, amount: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + amount);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function startOfWeek(day: string): string {
  return addDays(day, -((weekday(day) + 6) % 7));
}

export function dayRange(day: string, days = 1): { from: Date; to: Date } {
  return { from: toInstant(day, "00:00"), to: toInstant(addDays(day, days), "00:00") };
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(":");
  return Number(h) * 60 + Number(m);
}

export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Minutos desde el inicio de `day`, recortados a ese día (0 a 1440). */
export function minutesWithin(date: Date, day: string): number {
  const key = dateKey(date);
  if (key < day) return 0;
  if (key > day) return 1440;
  return toMinutes(timeKey(date));
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

export const longDay = (day: string) =>
  formatDay(day, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");

export const shortDay = (day: string) =>
  formatDay(day, { day: "2-digit", month: "2-digit", year: "numeric" });
