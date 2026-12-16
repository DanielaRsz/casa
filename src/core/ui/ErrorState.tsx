import Link from "next/link";
import { Lightbulb, TriangleAlert } from "lucide-react";
import { Button, buttonClasses } from "./Button";

type Props = {
  title?: string;
  message: string;
  /** Por qué pasó, en palabras simples. */
  why?: string;
  /** Qué puede hacer la persona. */
  todo?: string[];
  /** Acción «Reintentar» (solo desde componentes cliente). */
  onRetry?: () => void;
  /** Alternativa: enlace «Volver». */
  backHref?: string;
};

/** Error en español, claro y con una acción posible (FR-028). Nunca muestra trazas técnicas. */
export function ErrorState({ title = "Algo salió mal", message, why, todo, onRetry, backHref }: Props) {
  return (
    <section role="alert" className="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <span aria-hidden className="flex size-16 items-center justify-center rounded-3xl bg-amber-100 text-amber-600">
        <TriangleAlert className="size-8" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-neutral-600">{message}</p>
      </div>
      {why ? (
        <div className="w-full max-w-sm rounded-2xl bg-neutral-50 px-4 py-3 text-left">
          <h3 className="text-xs font-bold tracking-wide text-neutral-500 uppercase">¿Por qué pasó?</h3>
          <p className="mt-1 text-sm text-neutral-700">{why}</p>
        </div>
      ) : null}
      {todo && todo.length > 0 ? (
        <div className="w-full max-w-sm rounded-2xl bg-brand-soft px-4 py-3 text-left">
          <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-brand-dark uppercase">
            <Lightbulb aria-hidden className="size-3.5" /> ¿Qué puedes hacer?
          </h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm text-neutral-800">
            {todo.map((step) => (
              <li key={step} className="flex gap-2">
                <span aria-hidden className="text-brand">✓</span>
                {step}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-1 flex gap-3">
        {onRetry ? <Button onClick={onRetry}>Reintentar</Button> : null}
        {backHref ? (
          <Link href={backHref} className={buttonClasses("secundario")}>
            Volver al inicio
          </Link>
        ) : null}
      </div>
    </section>
  );
}
