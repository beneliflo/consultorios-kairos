import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-form";
import { ProfessionalForm } from "@/components/professional-form";
import { PageHeader } from "@/components/ui";
import { getProfessionals, getWorkingHours } from "@/lib/agenda";
import { requireAdmin } from "@/lib/auth";
import { setProfessionalActive } from "../actions";

export const metadata: Metadata = { title: "Profesional" };

export default async function ProfessionalPage({ params }: PageProps<"/profesionales/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const professional = (await getProfessionals(true)).find((p) => p.id === id);
  if (!professional) notFound();
  const hours = await getWorkingHours([id]);
  return (
    <div className="max-w-2xl">
      <PageHeader title={professional.name} detail={professional.active ? undefined : "Inactivo: no aparece en la agenda"}>
        <ActionButton
          action={setProfessionalActive.bind(null, id, !professional.active)}
          label={professional.active ? "Desactivar" : "Reactivar"}
          confirm={professional.active ? "¿Desactivar a este profesional? Deja de aparecer en la agenda y no recibe más mensajes. Sus turnos no se cancelan." : undefined}
        />
      </PageHeader>
      <div className="panel p-5">
        <ProfessionalForm
          professional={professional}
          hours={hours.map((h) => ({ weekday: h.weekday, startTime: h.startTime.slice(0, 5), endTime: h.endTime.slice(0, 5) }))}
        />
      </div>
    </div>
  );
}
