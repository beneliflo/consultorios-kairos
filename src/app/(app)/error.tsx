"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg font-bold">No pudimos cargar esta pantalla</h1>
      <p className="text-muted mt-1 mb-4 text-sm">Puede ser un corte momentáneo de conexión con la base de datos.</p>
      <button className="btn btn-primary" onClick={reset}>
        Reintentar
      </button>
    </div>
  );
}
