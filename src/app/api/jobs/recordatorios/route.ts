import { handleSchedule } from "@vercel/schedules";
import { runReminders } from "@/lib/reminders";

export const maxDuration = 300;

// La dispara Vercel Schedules cada 15 minutos (ver vercel.json). En Vercel esta
// función es privada: no tiene URL pública.
export const POST = handleSchedule(async () => {
  console.log("Recordatorios:", await runReminders());
});
