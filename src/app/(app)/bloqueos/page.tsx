import { asc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { ActionButton } from "@/components/action-form";
import { BlockForm } from "@/components/block-form";
import { Empty, PageHeader, Section } from "@/components/ui";
import { getDb } from "@/db";
import { blocks, professionals, type Block } from "@/db/schema";
import { getProfessionals } from "@/lib/agenda";
import { requireUser } from "@/lib/auth";
import { addDays, dateKey, longDay, timeKey } from "@/lib/time";
import { deleteBlock } from "./actions";

export const metadata: Metadata = { title: "Bloqueos" };

function describe({ startsAt, endsAt }: Block) {
  const first = dateKey(startsAt);
  const wholeDays = timeKey(startsAt) === "00:00" && timeKey(endsAt) === "00:00";
  if (!wholeDays) return `${longDay(first)}, de ${timeKey(startsAt)} a ${timeKey(endsAt)}`;
  const last = addDays(dateKey(endsAt), -1);
  return first === last ? longDay(first) : `${longDay(first)} al ${longDay(last)}`;
}

export default async function BlocksPage() {
  await requireUser();
  const db = await getDb();
  const [list, team] = await Promise.all([
    db
      .select({ block: blocks, professional: professionals.name })
      .from(blocks)
      .leftJoin(professionals, eq(professionals.id, blocks.professionalId))
      .where(gt(blocks.endsAt, new Date()))
      .orderBy(asc(blocks.startsAt)),
    getProfessionals(),
  ]);

  return (
    <>
      <PageHeader title="Bloqueos" detail="Fechas y horarios en los que no se dan turnos." />
      <div className="grid items-start gap-6 xl:grid-cols-[2fr_3fr]">
        <Section title="Nuevo bloqueo">
          <BlockForm professionals={team.map(({ id, name }) => ({ id, name }))} today={dateKey(new Date())} />
        </Section>
        <section className="panel overflow-hidden">
          <h2 className="border-line border-b px-5 py-3.5 font-bold">Vigentes y próximos</h2>
          {list.length ? (
            <ul className="divide-line divide-y">
              {list.map(({ block, professional }) => (
                <li key={block.id} className="flex items-center justify-between gap-4 px-5 py-3">
                  <div className="text-sm">
                    <p className="font-semibold first-letter:uppercase">{describe(block)}</p>
                    <p className="text-muted">{[professional ?? "Todo el consultorio", block.reason].filter(Boolean).join(" · ")}</p>
                  </div>
                  <ActionButton action={deleteBlock.bind(null, block.id)} label="Quitar" confirm="¿Quitar este bloqueo? Se van a poder dar turnos en ese horario." />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No hay fechas bloqueadas.</Empty>
          )}
        </section>
      </div>
    </>
  );
}
