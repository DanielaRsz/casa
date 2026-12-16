"use client";

import { useEffect, useId, useRef } from "react";
import { CircleAlert, Lightbulb, TriangleAlert, X } from "lucide-react";
import { explainError } from "@/core/errors/explain";
import type { ActionError } from "@/core/result";
import { Button } from "./Button";

type Props = {
  /** Error a mostrar; con `null` el diálogo está cerrado. Cada error nuevo (otro objeto o texto) lo vuelve a abrir. */
  error: ActionError | string | null | undefined;
  /** Se llama al cerrarlo (opcional: el diálogo se cierra solo). */
  onClose?: () => void;
};

/**
 * Ventana de error en español: qué pasó, por qué pasó y qué hacer (constitución IV). Usa el
 * `<dialog>` nativo, igual que ConfirmDialog; nunca muestra trazas ni código.
 */
export function ErrorDialog({ error, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (error && !dialog.open) {
      dialog.showModal();
      okRef.current?.focus();
    }
    if (!error && dialog.open) dialog.close();
  }, [error]);

  if (!error) {
    return <dialog ref={dialogRef} className="hidden" />;
  }
  const info = explainError(error);
  const Icon = info.tone === "aviso" ? CircleAlert : TriangleAlert;

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm animate-fade-up rounded-3xl bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[2px]"
    >
      <div className="relative flex flex-col gap-4 p-5">
        <button
          type="button"
          aria-label="Cerrar"
          onClick={() => dialogRef.current?.close()}
          className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full text-neutral-400 outline-none hover:bg-neutral-100 focus-visible:ring-2 focus-visible:ring-brand"
        >
          <X aria-hidden className="size-5" />
        </button>

        <div className="flex flex-col items-center gap-2 pt-2 text-center">
          <span
            aria-hidden
            className={`flex size-14 items-center justify-center rounded-2xl ${
              info.tone === "aviso" ? "bg-amber-100 text-amber-600" : "bg-red-100 text-red-600"
            }`}
          >
            <Icon className="size-7" />
          </span>
          <h2 id={titleId} className="text-lg font-bold text-neutral-900">
            {info.title}
          </h2>
          {info.message ? <p className="text-sm text-neutral-700">{info.message}</p> : null}
        </div>

        <div id={bodyId} className="flex flex-col gap-3">
          {info.details.length > 0 ? (
            <ul className="flex flex-col gap-1 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
              {info.details.map((detail) => (
                <li key={detail} className="flex gap-2">
                  <span aria-hidden>•</span>
                  {detail}
                </li>
              ))}
            </ul>
          ) : null}

          <section className="rounded-2xl bg-neutral-50 px-4 py-3">
            <h3 className="text-xs font-bold tracking-wide text-neutral-500 uppercase">¿Por qué pasó?</h3>
            <p className="mt-1 text-sm text-neutral-700">{info.why}</p>
          </section>

          <section className="rounded-2xl bg-brand-soft px-4 py-3">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-brand-dark uppercase">
              <Lightbulb aria-hidden className="size-3.5" /> ¿Qué puedes hacer?
            </h3>
            <ul className="mt-1 flex flex-col gap-1 text-sm text-neutral-800">
              {info.todo.map((step) => (
                <li key={step} className="flex gap-2">
                  <span aria-hidden className="text-brand">✓</span>
                  {step}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <Button ref={okRef} onClick={() => dialogRef.current?.close()} className="w-full">
          Entendido
        </Button>
      </div>
    </dialog>
  );
}
