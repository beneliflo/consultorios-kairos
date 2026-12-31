import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionButton, ActionForm } from "@/components/action-form";
import { Badge, Check, Field, PageHeader, Section } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/reminders";
import { changePassword, createUser, resetPassword, saveSettings, setUserActive } from "./actions";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const me = await requireUser();
  const password = (
    <Section title="Mi clave">
      <ActionForm action={changePassword} submitLabel="Cambiar clave" resetOnSuccess>
        <Field label="Clave actual">
          <input className="input" type="password" name="current" autoComplete="current-password" required />
        </Field>
        <Field label="Clave nueva" hint="Al menos 10 caracteres.">
          <input className="input" type="password" name="next" autoComplete="new-password" minLength={10} required />
        </Field>
        <Field label="Repetir clave nueva">
          <input className="input" type="password" name="repeat" autoComplete="new-password" minLength={10} required />
        </Field>
      </ActionForm>
    </Section>
  );
  if (me.role !== "admin") {
    return (
      <div className="max-w-md">
        <PageHeader title="Ajustes" />
        {password}
      </div>
    );
  }

  const db = await getDb();
  const [config, team] = await Promise.all([
    getSettings(),
    db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active, mustChangePassword: users.mustChangePassword })
      .from(users)
      .orderBy(asc(users.name)),
  ]);

  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Section title="Consultorio y recordatorios" detail="El nombre y la dirección aparecen en los mensajes a los pacientes.">
          <ActionForm action={saveSettings} submitLabel="Guardar ajustes">
            <Field label="Nombre del consultorio">
              <input className="input" name="clinicName" defaultValue={config.clinicName} required maxLength={120} />
            </Field>
            <Field label="Dirección">
              <input className="input" name="clinicAddress" defaultValue={config.clinicAddress} maxLength={200} />
            </Field>
            <Field label="Teléfono de contacto" hint="Se lo damos a quien responde un recordatorio y necesita hablar con alguien.">
              <input className="input" name="clinicPhone" defaultValue={config.clinicPhone} maxLength={40} />
            </Field>
            <Check name="patientReminders" label="Mandar recordatorios a los pacientes" defaultChecked={config.patientReminders} />
            <Field label="Anticipación del recordatorio al paciente">
              <select className="input" name="reminderHours" defaultValue={config.reminderHours}>
                <option value={24}>24 horas antes</option>
                <option value={48}>48 horas antes</option>
                <option value={72}>72 horas antes</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Agenda al profesional">
                <select className="input" name="summaryDay" defaultValue={config.summaryDay}>
                  <option value="day_before">El día anterior</option>
                  <option value="same_day">El mismo día</option>
                </select>
              </Field>
              <Field label="A las">
                <input className="input" type="time" name="summaryTime" defaultValue={config.summaryTime.slice(0, 5)} required />
              </Field>
            </div>
          </ActionForm>
        </Section>

        <div className="space-y-6">
          <Section title="Usuarios" detail="Cada persona entra con su propio email y clave.">
            <ul className="divide-line -mt-2 divide-y">
              {team.map((u) => (
                <li key={u.id} className="py-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{u.name}</p>
                      <p className="text-muted truncate">{u.email}</p>
                      {u.active && u.mustChangePassword && <p className="text-warn text-xs">Todavía no eligió su clave</p>}
                    </div>
                    <Badge tone={u.active ? "brand" : "neutral"}>{!u.active ? "Inactivo" : u.role === "admin" ? "Administrador" : "Equipo"}</Badge>
                  </div>
                  {u.id !== me.id && (
                    <details className="mt-1">
                      <summary className="text-brand w-fit py-1 font-semibold">Administrar</summary>
                      <div className="bg-ground mt-2 space-y-4 rounded-md p-4">
                        <ActionForm action={resetPassword.bind(null, u.id)} submitLabel="Cambiar clave" submitClassName="btn-secondary" resetOnSuccess>
                          <Field label="Clave inicial nueva" hint="La va a tener que cambiar al ingresar.">
                            <input className="input" type="password" name="password" autoComplete="new-password" minLength={10} required />
                          </Field>
                        </ActionForm>
                        <ActionButton action={setUserActive.bind(null, u.id, !u.active)} label={u.active ? "Desactivar acceso" : "Reactivar acceso"} />
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            <details className="border-line mt-2 border-t pt-3">
              <summary className="text-brand w-fit py-1 text-sm font-semibold">Agregar usuario</summary>
              <ActionForm action={createUser} submitLabel="Crear usuario" className="mt-3 space-y-4" resetOnSuccess>
                <Field label="Nombre">
                  <input className="input" name="name" required maxLength={120} />
                </Field>
                <Field label="Email">
                  <input className="input" type="email" name="email" autoComplete="off" required />
                </Field>
                <Field label="Permisos">
                  <select className="input" name="role" defaultValue="staff">
                    <option value="staff">Equipo: agenda, pacientes, bloqueos y recordatorios</option>
                    <option value="admin">Administrador: además, profesionales, ajustes y usuarios</option>
                  </select>
                </Field>
                <Field label="Clave inicial" hint="Al menos 10 caracteres. La va a tener que cambiar en su primer ingreso.">
                  <input className="input" type="password" name="password" autoComplete="new-password" minLength={10} required />
                </Field>
              </ActionForm>
            </details>
          </Section>
          {password}
        </div>
      </div>
    </>
  );
}
