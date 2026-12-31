import type { Metadata } from "next";
import { PatientForm } from "@/components/patient-form";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Nuevo paciente" };

export default async function NewPatientPage() {
  await requireUser();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Nuevo paciente" />
      <div className="panel p-5">
        <PatientForm />
      </div>
    </div>
  );
}
