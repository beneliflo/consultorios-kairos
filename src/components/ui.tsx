import type { ReactNode } from "react";
import type { AppointmentStatus, Message } from "@/db/schema";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-lg font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="7" className="fill-brand" />
        <path d="M10 7v18M22 7 11.5 16.5 22 25" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="11" cy="16.3" r="3.2" className="fill-now" />
      </svg>
      Kairos
    </span>
  );
}

export function PageHeader({ title, detail, children }: { title: string; detail?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {detail && <p className="text-muted mt-1 text-sm">{detail}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Section({ title, detail, children }: { title: string; detail?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel p-5">
      <h2 className="font-bold">{title}</h2>
      {detail && <p className="text-muted mt-1 text-sm">{detail}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="text-muted mt-1 block text-xs">{hint}</span>}
    </label>
  );
}

export function Check({ label, name, defaultChecked, hint }: { label: string; name: string; defaultChecked?: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="accent-brand mt-0.5 size-4 shrink-0" />
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-muted block text-xs">{hint}</span>}
      </span>
    </label>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted px-5 py-8 text-center text-sm">{children}</p>
);

const TONES = {
  neutral: "bg-ground text-muted",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  brand: "bg-brand-soft text-brand-dark",
};

export const Badge = ({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) => (
  <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);

export const STATUS: Record<AppointmentStatus, { label: string; tone: keyof typeof TONES }> = {
  pending: { label: "Sin confirmar", tone: "warn" },
  confirmed: { label: "Confirmado", tone: "ok" },
  attended: { label: "Atendido", tone: "brand" },
  no_show: { label: "Ausente", tone: "danger" },
  cancelled: { label: "Cancelado", tone: "neutral" },
};

export const StatusBadge = ({ status }: { status: AppointmentStatus }) => (
  <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>
);

export const MESSAGE_STATUS: Record<Message["status"], { label: string; tone: keyof typeof TONES }> = {
  sending: { label: "Enviando", tone: "neutral" },
  simulated: { label: "Simulado", tone: "warn" },
  sent: { label: "Enviado", tone: "brand" },
  delivered: { label: "Entregado", tone: "ok" },
  read: { label: "Leído", tone: "ok" },
  failed: { label: "Falló", tone: "danger" },
};
