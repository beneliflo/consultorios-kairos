import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const instant = (name: string) => timestamp(name, { withTimezone: true });

export const userRole = pgEnum("user_role", ["admin", "staff"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  // La clave la puso un administrador: hay que elegir una propia antes de usar el sistema.
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    // SHA-256 del token: quien lea la base no puede usar las sesiones.
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: instant("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_created_idx").on(t.createdAt)],
);

export const professionals = pgTable("professionals", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull().default(""),
  phone: text("phone"),
  color: text("color").notNull().default("#1f6f78"),
  slotMinutes: integer("slot_minutes").notNull().default(30),
  dailySummary: boolean("daily_summary").notNull().default(true),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const workingHours = pgTable(
  "working_hours",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(), // 0 = domingo … 6 = sábado
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
  },
  (t) => [index("working_hours_professional_idx").on(t.professionalId)],
);

export const patients = pgTable(
  "patients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dni: text("dni").unique(),
    phone: text("phone"),
    email: text("email"),
    birthDate: date("birth_date"),
    insurance: text("insurance").notNull().default(""),
    insuranceNumber: text("insurance_number").notNull().default(""),
    notes: text("notes").notNull().default(""),
    whatsappOptIn: boolean("whatsapp_opt_in").notNull().default(false),
    archivedAt: instant("archived_at"),
    createdAt: createdAt(),
  },
  (t) => [index("patients_name_idx").on(t.lastName, t.firstName)],
);

export const appointmentStatus = pgEnum("appointment_status", [
  "pending",
  "confirmed",
  "attended",
  "no_show",
  "cancelled",
]);

// La migración agrega una restricción EXCLUDE que impide dos turnos activos
// superpuestos para el mismo profesional (ver drizzle/).
export const appointments = pgTable(
  "appointments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    professionalId: uuid("professional_id")
      .notNull()
      .references(() => professionals.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => patients.id),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    status: appointmentStatus("status").notNull().default("pending"),
    // Quién hizo el último cambio de estado: el consultorio o el paciente por WhatsApp.
    statusBy: text("status_by", { enum: ["clinic", "patient"] }).notNull().default("clinic"),
    statusAt: instant("status_at").notNull().defaultNow(),
    reason: text("reason").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    index("appointments_professional_starts_idx").on(t.professionalId, t.startsAt),
    index("appointments_patient_idx").on(t.patientId),
    index("appointments_starts_idx").on(t.startsAt),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // null = bloquea a todo el consultorio
    professionalId: uuid("professional_id").references(() => professionals.id, {
      onDelete: "cascade",
    }),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("blocks_range_idx").on(t.startsAt, t.endsAt)],
);

export const messageKind = pgEnum("message_kind", [
  "patient_reminder",
  "professional_summary",
  "auto_reply",
]);

export const messageStatus = pgEnum("message_status", [
  "sending",
  "simulated",
  "sent",
  "delivered",
  "read",
  "failed",
]);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Evita envíos duplicados aunque el proceso corra dos veces a la vez.
    dedupeKey: text("dedupe_key").notNull().unique(),
    kind: messageKind("kind").notNull(),
    appointmentId: uuid("appointment_id").references(() => appointments.id, {
      onDelete: "cascade",
    }),
    // Horario del turno al momento del envío: si después se reprograma,
    // los botones del mensaje viejo dejan de tener efecto.
    appointmentStartsAt: instant("appointment_starts_at"),
    professionalId: uuid("professional_id").references(() => professionals.id, {
      onDelete: "cascade",
    }),
    recipientName: text("recipient_name").notNull(),
    recipientPhone: text("recipient_phone").notNull(),
    body: text("body").notNull(),
    status: messageStatus("status").notNull().default("sending"),
    attempts: integer("attempts").notNull().default(1),
    retryable: boolean("retryable").notNull().default(false),
    providerId: text("provider_id").unique(),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("messages_created_idx").on(t.createdAt),
    index("messages_appointment_idx").on(t.appointmentId),
  ],
);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  clinicName: text("clinic_name").notNull().default("Kairos"),
  clinicAddress: text("clinic_address").notNull().default(""),
  clinicPhone: text("clinic_phone").notNull().default(""),
  patientReminders: boolean("patient_reminders").notNull().default(true),
  reminderHours: integer("reminder_hours").notNull().default(24),
  summaryDay: text("summary_day", { enum: ["same_day", "day_before"] })
    .notNull()
    .default("day_before"),
  summaryTime: time("summary_time").notNull().default("20:00"),
});

export type User = typeof users.$inferSelect;
export type Professional = typeof professionals.$inferSelect;
export type WorkingHour = typeof workingHours.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type AppointmentStatus = Appointment["status"];
export type Block = typeof blocks.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Settings = typeof settings.$inferSelect;
