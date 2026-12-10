import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";

/** 404 en español (constitución IV). También cubre las secciones que aún no existen. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center pt-safe">
      <SearchX aria-hidden className="size-10 text-neutral-400" />
      <h1 className="text-lg font-semibold">No encontramos esta página</h1>
      <p className="text-sm text-neutral-600">Puede que esta sección todavía no esté disponible.</p>
      <Link href="/" className={buttonClasses("primario", "mt-2")}>
        Ir al inicio
      </Link>
    </main>
  );
}
