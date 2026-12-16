import Link from "next/link";
import { ChevronRight, Shirt } from "lucide-react";

/** Entrada a SmartWardrobe desde Perfil (no tiene pestaña propia en la barra inferior). */
export function WardrobeLink() {
  return (
    <Link
      href="/ropa"
      className="card pressable flex min-h-11 items-center gap-3 p-4 focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Shirt aria-hidden className="size-6 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">Ropa</span>
        <span className="block text-sm text-neutral-600">Tu guardarropa y el de tus dependientes, con fotos privadas.</span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-neutral-400" />
    </Link>
  );
}
