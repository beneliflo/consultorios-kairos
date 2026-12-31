// Aplica las migraciones de drizzle/ sobre DATABASE_URL.
// En Vercel corre antes de cada build de producción; en previews se omite para
// que una rama sin mergear no modifique la base de producción.
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log("Migraciones omitidas: no es un build de producción.");
} else if (!url) {
  console.error("Falta DATABASE_URL. Conectá una base Postgres al proyecto.");
  process.exit(1);
} else {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  await client.end();
  console.log("Migraciones aplicadas.");
}
