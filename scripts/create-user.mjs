// Crea un usuario administrador (o le cambia la clave si ya existe).
// Uso: npm run user:create
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import pg from "pg";
import { hashPassword } from "../src/lib/password.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL. Corré antes: vercel env pull .env.local");
  process.exit(1);
}

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
const name = (await rl.question("Nombre: ")).trim();
const email = (await rl.question("Email: ")).trim().toLowerCase();
process.stdout.write("Clave (mínimo 10 caracteres, no se muestra): ");
muted = true;
const password = await rl.question("");
muted = false;
rl.close();
console.log();

if (!name || !email.includes("@") || password.length < 10) {
  console.error("Datos inválidos: revisá el nombre, el email y el largo de la clave.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(
  `insert into users (name, email, password_hash, role) values ($1, $2, $3, 'admin')
   on conflict (email) do update
     set name = excluded.name, password_hash = excluded.password_hash, role = 'admin', active = true, must_change_password = false`,
  [name, email, await hashPassword(password)],
);
await client.query(
  "delete from sessions where user_id = (select id from users where email = $1)",
  [email],
);
await client.end();
console.log(`Listo: ${email} ya puede ingresar.`);
