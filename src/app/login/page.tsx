import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field, Logo } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { loginAction } from "./actions";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="panel w-full max-w-sm p-7">
        <Logo />
        <h1 className="mt-6 mb-5 text-xl font-bold tracking-tight">Ingresá al consultorio</h1>
        <ActionForm action={loginAction} submitLabel="Ingresar">
          <Field label="Email">
            <input className="input" type="email" name="email" autoComplete="username" required autoFocus />
          </Field>
          <Field label="Clave">
            <input className="input" type="password" name="password" autoComplete="current-password" required />
          </Field>
        </ActionForm>
      </div>
    </main>
  );
}
