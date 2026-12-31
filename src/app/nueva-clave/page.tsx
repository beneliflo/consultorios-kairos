import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { chooseOwnPassword, logoutAction } from "@/app/login/actions";
import { ActionForm } from "@/components/action-form";
import { AuthShell, Field } from "@/components/ui";
import { getUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Elegí tu clave" };

export default async function NewPasswordPage() {
  const user = (await getUser()) ?? redirect("/login");
  if (!user.mustChangePassword) redirect("/");
  return (
    <AuthShell
      title={`Hola, ${user.name}. Elegí tu clave`}
      detail="La que usaste te la dio el administrador. Para seguir, elegí una que sepas sólo vos."
    >
      <ActionForm action={chooseOwnPassword} submitLabel="Guardar y entrar">
        <input type="hidden" name="username" value={user.email} autoComplete="username" readOnly />
        <Field label="Clave nueva" hint="Al menos 10 caracteres.">
          <input className="input" type="password" name="next" autoComplete="new-password" minLength={10} required autoFocus />
        </Field>
        <Field label="Repetir clave nueva">
          <input className="input" type="password" name="repeat" autoComplete="new-password" minLength={10} required />
        </Field>
      </ActionForm>
      <form action={logoutAction} className="mt-4">
        <button className="text-muted hover:text-ink min-h-8 text-sm font-semibold">Salir</button>
      </form>
    </AuthShell>
  );
}
