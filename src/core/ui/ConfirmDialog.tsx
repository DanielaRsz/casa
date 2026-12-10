"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";

type Props = {
  /** Texto del botón que abre el diálogo. */
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  /** `peligro` para acciones destructivas. */
  variant?: "primario" | "peligro";
  /** Acción confirmada; puede ser una Server Action. */
  onConfirm: () => void | Promise<void>;
};

/** Confirmación con el `<dialog>` nativo; botones de 44 px (constitución II). */
export function ConfirmDialog({
  triggerLabel,
  triggerVariant = "secundario",
  title,
  description,
  confirmLabel,
  variant = "primario",
  onConfirm,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      await onConfirm();
      dialogRef.current?.close();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button variant={triggerVariant} onClick={() => dialogRef.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-3 p-5">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <div className="text-sm text-neutral-600">{description}</div>
          <div className="mt-2 flex justify-end gap-3">
            <Button variant="fantasma" onClick={() => dialogRef.current?.close()} disabled={pending}>
              Cancelar
            </Button>
            <Button variant={variant} onClick={confirm} pending={pending}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
