"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";

export type ActionState = { ok?: string; error?: string };

/**
 * Formulario con acción de servidor. Conserva lo escrito si hay un error
 * (React borra los campos cuando se usa `action` directamente).
 */
export function ActionForm({
  action,
  submitLabel,
  submitClassName = "btn-primary",
  resetOnSuccess = false,
  onSuccess,
  extra,
  className = "space-y-4",
  children,
}: {
  action: (data: FormData) => Promise<ActionState | void>;
  submitLabel: string;
  submitClassName?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  extra?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState({});
    startTransition(async () => {
      const result = (await action(data)) ?? {};
      setState(result);
      if (!result.error) {
        if (resetOnSuccess) form.reset();
        onSuccess?.();
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className={className}>
      {children}
      <Feedback state={state} />
      <div className="flex flex-wrap items-center gap-2">
        <button className={`btn ${submitClassName}`} disabled={pending}>
          {pending ? "Un momento…" : submitLabel}
        </button>
        {extra}
      </div>
    </form>
  );
}

export function Feedback({ state }: { state: ActionState }) {
  return (
    <div role="status" aria-live="polite" className="empty:hidden">
      {state.error && <p className="bg-danger-soft text-danger rounded-md px-3 py-2 text-sm">{state.error}</p>}
      {state.ok && <p className="bg-ok-soft text-ok rounded-md px-3 py-2 text-sm">{state.ok}</p>}
    </div>
  );
}

/** Botón suelto que ejecuta una acción; con `confirm` pide confirmación antes. */
export function ActionButton({
  action,
  label,
  confirm,
  className = "btn-secondary",
}: {
  action: () => Promise<ActionState | void>;
  label: string;
  confirm?: string;
  className?: string;
}) {
  const [state, setState] = useState<ActionState>({});
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <button
        type="button"
        className={`btn ${className}`}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          startTransition(async () => setState((await action()) ?? {}));
        }}
      >
        {pending ? "Un momento…" : label}
      </button>
      <Feedback state={state} />
    </div>
  );
}
