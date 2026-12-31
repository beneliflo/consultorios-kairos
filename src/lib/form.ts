import { z } from "zod";
import { normalizePhone } from "./phone";
import { isDateKey } from "./time";

/** Valida un formulario; devuelve los datos o el primer error en castellano. */
export function parseForm<T extends z.ZodType>(
  schema: T,
  data: FormData,
): { data: z.output<T>; error?: undefined } | { data?: undefined; error: string } {
  const result = schema.safeParse(Object.fromEntries(data));
  return result.success ? { data: result.data } : { error: result.error.issues[0].message };
}

export const text = (max = 200) => z.string().trim().max(max, `Hay un texto demasiado largo (máximo ${max}).`).default("");
export const required = (message: string, max = 120) => z.string({ error: message }).trim().min(1, message).max(max, message);
export const id = (message = "Falta un dato obligatorio.") => z.uuid({ error: message });
export const checkbox = z.preprocess((value) => value === "on", z.boolean());
export const day = (message = "Elegí una fecha válida.") => z.string({ error: message }).refine(isDateKey, message);
export const clock = (message = "Elegí un horario válido.") =>
  z.string({ error: message }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, message);

export const phone = z
  .string()
  .default("")
  .transform((value, ctx) => {
    if (!value.trim()) return null;
    const normalized = normalizePhone(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "El celular no es válido. Escribilo con código de área, por ejemplo 11 2345-6789." });
      return z.NEVER;
    }
    return normalized;
  });

export const newPassword = z
  .string({ error: "Escribí una clave." })
  .min(10, "La clave tiene que tener al menos 10 caracteres.")
  .max(200, "La clave es demasiado larga.");

/** Código de error de Postgres, si lo hay (Drizzle lo envuelve en `cause`). */
export function pgCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.cause?.code ?? e?.code;
}
export const UNIQUE_VIOLATION = "23505";
export const OVERLAP_VIOLATION = "23P01";
