import { timingSafeEqual } from "node:crypto";
import { handleWebhook, type WebhookPayload } from "@/lib/reminders";
import { verifySignature } from "@/lib/whatsapp";

/** Meta llama una vez a esta dirección para validar el webhook. */
export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const expected = Buffer.from(process.env.WHATSAPP_VERIFY_TOKEN ?? "");
  const received = Buffer.from(params.get("hub.verify_token") ?? "");
  const valid =
    params.get("hub.mode") === "subscribe" &&
    expected.length > 0 &&
    received.length === expected.length &&
    timingSafeEqual(received, expected);
  return valid
    ? new Response(params.get("hub.challenge"), { headers: { "Content-Type": "text/plain" } })
    : new Response("Forbidden", { status: 403 });
}

/** Estados de entrega y respuestas de los pacientes. */
export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifySignature(rawBody, request.headers.get("x-hub-signature-256"))) {
    return new Response("Unauthorized", { status: 401 });
  }
  await handleWebhook(JSON.parse(rawBody) as WebhookPayload);
  return new Response("OK");
}
