import type { Metadata } from "next";
import { ProfessionalForm } from "@/components/professional-form";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Nuevo profesional" };

export default async function NewProfessionalPage() {
  await requireAdmin();
  return (
    <div className="max-w-2xl">
      <PageHeader title="Nuevo profesional" />
      <div className="panel p-5">
        <ProfessionalForm />
      </div>
    </div>
  );
}
