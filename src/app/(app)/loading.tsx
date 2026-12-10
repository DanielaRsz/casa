import { Spinner } from "@/core/ui/Spinner";

/** Estado de carga global de la zona autenticada (constitución IV). */
export default function Loading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-neutral-500">
      <Spinner className="size-8" />
      <p className="text-sm">Cargando…</p>
    </div>
  );
}
