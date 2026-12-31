import { savePatient } from "@/app/(app)/pacientes/actions";
import type { Patient } from "@/db/schema";
import { formatPhone } from "@/lib/phone";
import { ActionForm } from "./action-form";
import { Check, Field } from "./ui";

export function PatientForm({ patient }: { patient?: Patient }) {
  return (
    <ActionForm action={savePatient.bind(null, patient?.id ?? null)} submitLabel={patient ? "Guardar cambios" : "Crear paciente"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre">
          <input className="input" name="firstName" defaultValue={patient?.firstName} required maxLength={120} />
        </Field>
        <Field label="Apellido">
          <input className="input" name="lastName" defaultValue={patient?.lastName} required maxLength={120} />
        </Field>
        <Field label="DNI">
          <input className="input" name="dni" inputMode="numeric" defaultValue={patient?.dni ?? ""} maxLength={20} />
        </Field>
        <Field label="Fecha de nacimiento">
          <input className="input" type="date" name="birthDate" defaultValue={patient?.birthDate ?? ""} />
        </Field>
        <Field label="Celular" hint="Con código de área, sin 0 ni 15.">
          <input className="input" type="tel" name="phone" defaultValue={formatPhone(patient?.phone ?? null)} placeholder="11 2345-6789" />
        </Field>
        <Field label="Email">
          <input className="input" type="email" name="email" defaultValue={patient?.email ?? ""} />
        </Field>
        <Field label="Obra social o prepaga">
          <input className="input" name="insurance" defaultValue={patient?.insurance} placeholder="Particular" maxLength={120} />
        </Field>
        <Field label="Número de afiliado">
          <input className="input" name="insuranceNumber" defaultValue={patient?.insuranceNumber} maxLength={60} />
        </Field>
      </div>
      <Field label="Notas" hint="Las ve todo el equipo del consultorio.">
        <textarea className="input min-h-24" name="notes" defaultValue={patient?.notes} maxLength={4000} />
      </Field>
      <Check
        name="whatsappOptIn"
        label="Acepta recibir recordatorios por WhatsApp"
        hint="Marcalo sólo si el paciente dio su consentimiento."
        defaultChecked={patient?.whatsappOptIn}
      />
    </ActionForm>
  );
}
