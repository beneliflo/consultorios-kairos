import { hashPassword } from "@/lib/password";
import { addDays, dateKey, toInstant, weekday } from "@/lib/time";
import type { Db } from "./index";
import { appointments, blocks, patients, professionals, settings, users, workingHours } from "./schema";

// Sólo se usa con la base local de desarrollo: nunca corre si hay DATABASE_URL.
export const DEMO_USER = { email: "demo@kairos.local", password: "kairos-demo-local" };

export async function seedDemo(db: Db) {
  if ((await db.select({ id: users.id }).from(users).limit(1)).length) return;

  await db.insert(users).values({
    email: DEMO_USER.email,
    name: "Usuario demo",
    passwordHash: await hashPassword(DEMO_USER.password),
    role: "admin",
  });
  await db.update(settings).set({
    clinicName: "Consultorio Kairos",
    clinicAddress: "Av. Ejemplo 1234, 2.º B",
  });

  // Los teléfonos son ficticios (prefijo 555).
  const [lucia, martin] = await db
    .insert(professionals)
    .values([
      { name: "Lic. Lucía Ferro", specialty: "Psicología", phone: "+5491155550101", color: "#1f6f78", slotMinutes: 60 },
      { name: "Dr. Martín Sosa", specialty: "Clínica médica", phone: "+5491155550102", color: "#8a5a9e", slotMinutes: 30 },
    ])
    .returning();

  await db.insert(workingHours).values([
    ...[1, 2, 3, 4, 5].flatMap((day) => [
      { professionalId: lucia.id, weekday: day, startTime: "09:00", endTime: "13:00" },
      { professionalId: lucia.id, weekday: day, startTime: "15:00", endTime: "19:00" },
    ]),
    ...[1, 3, 5].map((day) => ({ professionalId: martin.id, weekday: day, startTime: "08:00", endTime: "14:00" })),
    ...[2, 4].map((day) => ({ professionalId: martin.id, weekday: day, startTime: "14:00", endTime: "20:00" })),
  ]);

  const people = await db
    .insert(patients)
    .values(
      [
        ["Ana", "Benítez", "30111222", "OSDE"],
        ["Bruno", "Castro", "28333444", "Swiss Medical"],
        ["Carla", "Domínguez", "35555666", "Particular"],
        ["Diego", "Espósito", "26777888", "IOMA"],
        ["Elena", "Funes", "40999000", "Galeno"],
        ["Facundo", "Giménez", "33222111", "OSDE"],
      ].map(([firstName, lastName, dni, insurance], i) => ({
        firstName,
        lastName,
        dni,
        insurance,
        phone: `+549115555020${i}`,
        whatsappOptIn: i !== 3,
      })),
    )
    .returning();

  // Turnos en el día hábil actual o próximo y los dos siguientes.
  let day = dateKey(new Date());
  const days: string[] = [];
  while (days.length < 3) {
    if (![0, 6].includes(weekday(day))) days.push(day);
    day = addDays(day, 1);
  }
  const plan: [number, typeof lucia, string, number, "pending" | "confirmed"][] = [
    [0, lucia, "09:00", 0, "confirmed"],
    [0, lucia, "11:00", 1, "pending"],
    [0, lucia, "16:00", 2, "confirmed"],
    [0, martin, "14:30", 3, "pending"],
    [1, lucia, "10:00", 4, "pending"],
    [1, lucia, "17:00", 0, "pending"],
    [1, martin, "15:00", 5, "confirmed"],
    [2, lucia, "09:00", 2, "pending"],
    [2, martin, "16:00", 1, "pending"],
  ];
  await db.insert(appointments).values(
    plan.map(([d, professional, time, person, status]) => {
      const startsAt = toInstant(days[d], time);
      return {
        professionalId: professional.id,
        patientId: people[person].id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + professional.slotMinutes * 60_000),
        status,
      };
    }),
  );
  await db.insert(blocks).values({
    professionalId: lucia.id,
    startsAt: toInstant(addDays(days[2], 7), "00:00"),
    endsAt: toInstant(addDays(days[2], 10), "00:00"),
    reason: "Congreso",
  });
}
