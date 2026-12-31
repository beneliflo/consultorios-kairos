import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AuthShell, Field } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { loginAction } from "./actions";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <AuthShell title="Ingresá al consultorio">
      <ActionForm action={loginAction} submitLabel="Ingresar">
        <Field label="Email">
          <input className="input" type="email" name="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Clave">
          <input className="input" type="password" name="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
      <p className="text-muted mt-5 text-sm">
        <span className="text-ink font-semibold">¿Olvidaste tu clave?</span> Pedile una nueva a un administrador del consultorio.
      </p>
    </AuthShell>
  );
}
