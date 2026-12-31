import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const globalStore = globalThis as unknown as { kairosDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const connectionString = process.env.DATABASE_URL;
  if (connectionString) {
    const pool = new Pool({ connectionString, max: 5 });
    attachDatabasePool(pool);
    return drizzle(pool, { schema });
  }
  if (process.env.NODE_ENV !== "production") {
    // Sin DATABASE_URL, en desarrollo se usa un Postgres embebido con datos de ejemplo.
    const { createLocalDb } = await import("./local");
    return createLocalDb();
  }
  throw new Error("Falta la variable DATABASE_URL.");
}

export function getDb(): Promise<Db> {
  globalStore.kairosDb ??= connect().catch((error) => {
    globalStore.kairosDb = undefined;
    throw error;
  });
  return globalStore.kairosDb;
}
