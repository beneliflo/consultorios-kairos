import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// API oficial de WhatsApp (Meta Cloud API). Los mensajes que inicia el
// consultorio tienen que usar plantillas aprobadas por Meta; los textos de
// abajo deben coincidir con los cargados en WhatsApp Manager (ver README).

const API_VERSION = "v27.0";

export const TEMPLATES = {
  patientReminder: {
    name: "recordatorio_turno",
    text: "Hola {{1}}, te recordamos tu turno con {{2}} el {{3}} a las {{4}} en {{5}}. ¿Nos confirmás si venís?",
    buttons: [
      { text: "Confirmo", payload: "CONFIRMAR" },
      { text: "Cancelar turno", payload: "CANCELAR" },
    ],
  },
  professionalSummary: {
    name: "agenda_profesional",
    text: "Hola {{1}}, tu agenda del {{2}} tiene {{3}}: {{4}}. Podés ver el detalle en el sistema de turnos.",
    buttons: [],
  },
} as const;

type TemplateKey = keyof typeof TEMPLATES;

export class SendError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

function credentials() {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  return token && phoneNumberId ? { token, phoneNumberId } : null;
}

/** Sin credenciales no se envía nada: los mensajes quedan registrados como simulados. */
export const isLive = () => credentials() !== null;

/** Meta rechaza parámetros con saltos de línea, tabulaciones o varios espacios seguidos. */
export const cleanParam = (value: string) => value.replace(/\s+/g, " ").trim() || "-";

export function renderTemplate(key: TemplateKey, params: string[]): string {
  return TEMPLATES[key].text.replace(/\{\{(\d+)\}\}/g, (_, n) => cleanParam(params[Number(n) - 1]));
}

async function post(body: Record<string, unknown>): Promise<string> {
  const auth = credentials();
  if (!auth) throw new SendError("WhatsApp no está configurado.", false);
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/${API_VERSION}/${auth.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...body }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // No sabemos si Meta llegó a recibirlo: no se reintenta para no mandarlo dos veces.
    throw new SendError("No hubo respuesta de WhatsApp.", false);
  }
  const data = (await response.json().catch(() => null)) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number };
  } | null;
  const id = data?.messages?.[0]?.id;
  if (response.ok && id) return id;
  throw new SendError(
    data?.error?.message
      ? `${data.error.message}${data.error.code ? ` (código ${data.error.code})` : ""}`
      : `WhatsApp respondió ${response.status}.`,
    response.status === 429 || response.status >= 500,
  );
}

export function sendTemplate(to: string, key: TemplateKey, params: string[]): Promise<string> {
  const template = TEMPLATES[key];
  return post({
    to,
    type: "template",
    template: {
      name: template.name,
      language: { code: "es_AR" },
      components: [
        {
          type: "body",
          parameters: params.map((text) => ({ type: "text", text: cleanParam(text) })),
        },
        ...template.buttons.map((button, index) => ({
          type: "button",
          sub_type: "quick_reply",
          index: String(index),
          parameters: [{ type: "payload", payload: button.payload }],
        })),
      ],
    },
  });
}

/** Texto libre: Meta sólo lo permite dentro de las 24 h desde el último mensaje de la persona. */
export function sendText(to: string, text: string): Promise<string> {
  return post({ to, type: "text", text: { body: text } });
}

export function verifySignature(rawBody: string, header: string | null): boolean {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const received = Buffer.from(header.slice(7), "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
