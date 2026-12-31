import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center">
      <div>
        <h1 className="text-xl font-bold">Esa página no existe</h1>
        <Link href="/" className="btn btn-secondary mt-4">
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
