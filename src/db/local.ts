import { mkdir } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "./index";
import * as schema from "./schema";
import { seedDemo } from "./seed-demo";

/** Postgres embebido. `dataDir` vacío = sólo en memoria (tests). */
export async function createLocalDb(dataDir = path.join(process.cwd(), ".data", "pg")): Promise<Db> {
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const client = new PGlite({ dataDir: dataDir || undefined, extensions: { btree_gist } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  if (dataDir) await seedDemo(db as unknown as Db);
  return db as unknown as Db;
}
