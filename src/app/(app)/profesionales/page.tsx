import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { getProfessionals } from "@/lib/agenda";
import { requireAdmin } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Profesionales" };

export default async function ProfessionalsPage() {
  await requireAdmin();
  const team = await getProfessionals(true);
  return (
    <>
      <PageHeader title="Profesionales">
        <Link href="/profesionales/nuevo" className="btn btn-primary">
          Nuevo profesional
        </Link>
      </PageHeader>
      <div className="panel overflow-hidden">
        {team.length ? (
          <ul className="divide-line divide-y">
            {team.map((p) => (
              <li key={p.id}>
                <Link href={`/profesionales/${p.id}`} className="hover:bg-ground flex items-center gap-4 px-5 py-3.5 text-sm">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden />
                  <span className="flex-1">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-muted">{[p.specialty, `turnos de ${p.slotMinutes} min`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="text-muted hidden sm:block">{formatPhone(p.phone)}</span>
                  {!p.active && <Badge tone="neutral">Inactivo</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Cargá el primer profesional para empezar a dar turnos.</Empty>
        )}
      </div>
    </>
  );
}
