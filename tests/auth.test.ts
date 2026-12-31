import { beforeEach, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { createLocalDb } from "@/db/local";
import { sessions, users } from "@/db/schema";
import { hashPassword } from "@/lib/password";

const state = vi.hoisted(() => ({ db: undefined as unknown, cookie: undefined as string | undefined }));
vi.mock("@/db", () => ({ getDb: async () => state.db }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`→ ${to}`);
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "1.1.1.1" }),
  cookies: async () => ({
    get: () => (state.cookie ? { value: state.cookie } : undefined),
    set: (_name: string, value: string) => (state.cookie = value),
    delete: () => (state.cookie = undefined),
  }),
}));

const { login, requireUser } = await import("@/lib/auth");
const { chooseOwnPassword } = await import("@/app/login/actions");
const { searchPatients } = await import("@/app/(app)/agenda/actions");
const { createUser, resetPassword } = await import("@/app/(app)/ajustes/actions");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
};
const INITIAL = "clave-inicial-1";
const OWN = "mi-propia-clave";
let db: Db;

beforeEach(async () => {
  db = await createLocalDb("");
  state.db = db;
  state.cookie = undefined;
  await db.insert(users).values({ name: "Admin", email: "admin@x.test", role: "admin", passwordHash: await hashPassword(OWN) });
  await login("admin@x.test", OWN);
  await createUser(form({ name: "Ana", email: "ana@x.test", role: "staff", password: INITIAL }));
});

it("una cuenta nueva no puede usar nada hasta elegir su clave", async () => {
  expect(await login("ana@x.test", INITIAL)).toEqual({});
  await expect(requireUser()).rejects.toThrow("→ /nueva-clave");
  await expect(searchPatients("")).rejects.toThrow("→ /nueva-clave"); // tampoco llamando a las acciones directo

  expect(await chooseOwnPassword(form({ next: INITIAL, repeat: INITIAL }))).toEqual({
    error: "Elegí una clave distinta de la que te dieron.",
  });
  expect((await chooseOwnPassword(form({ next: "corta", repeat: "corta" }))).error).toContain("10 caracteres");
  await expect(chooseOwnPassword(form({ next: OWN, repeat: OWN }))).rejects.toThrow(/→ \/$/);

  expect((await requireUser()).email).toBe("ana@x.test");
  expect((await login("ana@x.test", INITIAL)).error).toBeDefined();
  expect(await login("ana@x.test", OWN)).toEqual({});
});

it("si el administrador le cambia la clave, tiene que elegir otra de nuevo", async () => {
  const ana = (await db.select().from(users)).find((u) => u.email === "ana@x.test")!;
  await db.update(users).set({ mustChangePassword: false });
  await resetPassword(ana.id, form({ password: "otra-inicial-22" }));
  await login("ana@x.test", "otra-inicial-22");
  await expect(requireUser()).rejects.toThrow("→ /nueva-clave");
});

it("sin sesión no se puede cambiar ninguna clave", async () => {
  state.cookie = undefined;
  await expect(chooseOwnPassword(form({ next: OWN, repeat: OWN }))).rejects.toThrow("→ /login");
});

it("bloquea después de 5 claves incorrectas", async () => {
  await db.delete(sessions);
  for (let i = 0; i < 5; i++) await login("admin@x.test", "incorrecta");
  expect((await login("admin@x.test", OWN)).error).toContain("Demasiados intentos");
});
