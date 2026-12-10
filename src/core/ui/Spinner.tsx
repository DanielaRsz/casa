import { LoaderCircle } from "lucide-react";

type Props = { className?: string; label?: string };

/** Indicador de carga accesible. */
export function Spinner({ className = "size-5", label = "Cargando…" }: Props) {
  return (
    <span role="status" className="inline-flex items-center">
      <LoaderCircle aria-hidden className={`animate-spin ${className}`} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
