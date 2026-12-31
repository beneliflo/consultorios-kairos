"use server";

import { refresh } from "next/cache";
import type { ActionState } from "@/components/action-form";
import { requireUser } from "@/lib/auth";
import { runReminders } from "@/lib/reminders";

export async function runNow(): Promise<ActionState> {
  await requireUser();
  const { sent, simulated, failed } = await runReminders();
  refresh();
  if (!sent && !simulated && !failed) return { ok: "No hay nada pendiente de enviar en este momento." };
  const parts = [sent && `${sent} enviados`, simulated && `${simulated} simulados`, failed && `${failed} con error`];
  return { ok: `Listo: ${parts.filter(Boolean).join(", ")}.` };
}
