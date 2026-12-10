import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button, buttonClasses } from "./Button";

type Props = {
  title?: string;
  message: string;
  /** Acción «Reintentar» (solo desde componentes cliente). */
  onRetry?: () => void;
  /** Alternativa: enlace «Volver». */
  backHref?: string;
};

/** Error en español, claro y con una acción posible (FR-028). Nunca muestra trazas técnicas. */
export function ErrorState({ title = "Algo salió mal", message, onRetry, backHref }: Props) {
  return (
    <section role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <TriangleAlert aria-hidden className="size-10 text-amber-500" />
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-neutral-600">{message}</p>
      <div className="mt-2 flex gap-3">
        {onRetry ? <Button onClick={onRetry}>Reintentar</Button> : null}
        {backHref ? (
          <Link href={backHref} className={buttonClasses("secundario")}>
            Volver
          </Link>
        ) : null}
      </div>
    </section>
  );
}
