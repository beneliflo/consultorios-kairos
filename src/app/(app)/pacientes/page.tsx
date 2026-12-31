import { and, asc, count, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { getDb } from "@/db";
import { patients } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Pacientes" };
const PAGE_SIZE = 50;

export default async function PatientsPage({ searchParams }: PageProps<"/pacientes">) {
  await requireUser();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const archived = params.archivados === "1";
  const page = Math.max(1, Math.trunc(Number(params.pagina)) || 1);

  const where = and(
    archived ? isNotNull(patients.archivedAt) : isNull(patients.archivedAt),
    ...query
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const like = `%${word.replace(/[\\%_]/g, "\\$&")}%`;
        return or(ilike(patients.firstName, like), ilike(patients.lastName, like), ilike(patients.dni, like), ilike(patients.phone, like));
      }),
  );
  const db = await getDb();
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(patients).where(where).orderBy(asc(patients.lastName), asc(patients.firstName)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(patients).where(where),
  ]);
  const pageHref = (n: number) =>
    `/pacientes?${new URLSearchParams({ ...(query && { q: query }), ...(archived && { archivados: "1" }), pagina: String(n) })}`;

  return (
    <>
      <PageHeader title={archived ? "Pacientes archivados" : "Pacientes"} detail={total === 1 ? "1 paciente" : `${total} pacientes`}>
        <Link href={archived ? "/pacientes" : "/pacientes?archivados=1"} className="btn btn-secondary">
          {archived ? "Ver activos" : "Ver archivados"}
        </Link>
        <Link href="/pacientes/nuevo" className="btn btn-primary">
          Nuevo paciente
        </Link>
      </PageHeader>

      <form className="mb-4 flex max-w-lg gap-2" role="search">
        {archived && <input type="hidden" name="archivados" value="1" />}
        <input className="input" type="search" name="q" defaultValue={query} placeholder="Apellido, nombre, DNI o celular" aria-label="Buscar pacientes" />
        <button className="btn btn-secondary" aria-label="Buscar">
          <Search className="size-4" />
        </button>
      </form>

      <div className="panel overflow-hidden">
        {rows.length ? (
          <ul className="divide-line divide-y">
            {rows.map((p) => (
              <li key={p.id}>
                <Link href={`/pacientes/${p.id}`} className="hover:bg-ground grid gap-x-6 gap-y-0.5 px-5 py-3 text-sm sm:grid-cols-[2fr_1fr_1fr_1fr] sm:items-center">
                  <span className="text-base font-semibold sm:text-sm">
                    {p.lastName}, {p.firstName}
                  </span>
                  <span className="text-muted">{p.dni ? `DNI ${p.dni}` : ""}</span>
                  <span className="text-muted">{formatPhone(p.phone)}</span>
                  <span className="text-muted">{p.insurance}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{query ? "Nadie coincide con esa búsqueda." : archived ? "No hay pacientes archivados." : "Todavía no cargaste pacientes."}</Empty>
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className="btn btn-secondary">Anteriores</Link> : <span />}
          <span className="text-muted">
            Página {page} de {Math.ceil(total / PAGE_SIZE)}
          </span>
          {page * PAGE_SIZE < total ? <Link href={pageHref(page + 1)} className="btn btn-secondary">Siguientes</Link> : <span />}
        </div>
      )}
    </>
  );
}
