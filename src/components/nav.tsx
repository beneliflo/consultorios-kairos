"use client";

import { BellRing, CalendarDays, CalendarOff, LogOut, Settings, Stethoscope, Sun, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/login/actions";
import { Logo } from "./ui";

const ITEMS = [
  { href: "/", label: "Hoy", icon: Sun },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/pacientes", label: "Pacientes", icon: Users },
  { href: "/bloqueos", label: "Bloqueos", icon: CalendarOff },
  { href: "/recordatorios", label: "Recordatorios", icon: BellRing },
  { href: "/profesionales", label: "Profesionales", icon: Stethoscope, admin: true },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

export function Nav({ user }: { user: { name: string; role: string } }) {
  const pathname = usePathname();
  return (
    <aside className="border-line bg-surface sticky top-0 z-30 flex shrink-0 flex-col border-b lg:h-dvh lg:w-56 lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between px-4 pt-3 lg:px-5 lg:pt-5 lg:pb-4">
        <Logo className="text-brand-dark w-28 lg:w-32" />
        <form action={logoutAction} className="lg:hidden">
          <button className="text-muted flex size-10 items-center justify-center" aria-label="Salir">
            <LogOut className="size-5" />
          </button>
        </form>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 py-2 lg:flex-col" aria-label="Principal">
        {ITEMS.filter((item) => !item.admin || user.role === "admin").map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-md px-3 text-sm font-semibold ${
                active ? "bg-brand-soft text-brand-dark" : "text-muted hover:bg-ground hover:text-ink"
              }`}
            >
              <Icon className="size-4.5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="border-line mt-auto hidden items-center justify-between gap-2 border-t px-5 py-3 lg:flex">
        <span className="truncate text-sm">{user.name}</span>
        <form action={logoutAction}>
          <button className="text-muted hover:text-ink flex size-10 items-center justify-center" aria-label="Salir" title="Salir">
            <LogOut className="size-4.5" />
          </button>
        </form>
      </div>
    </aside>
  );
}
