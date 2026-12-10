"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import type { ActionError } from "@/core/result";
import { deleteUser } from "../actions";

type Props = { userId: string; email: string };

/** Eliminación definitiva: pide escribir el correo de la cuenta para confirmar (FR-002). */
export function DeleteUserDialog({ userId, email }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [confirmEmail, setConfirmEmail] = useState("");
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setConfirmEmail("");
    setError(null);
    dialogRef.current?.showModal();
  }

  function submit() {
    startTransition(async () => {
      const result = await deleteUser({ userId, email, confirmEmail });
      if (result.ok) {
        dialogRef.current?.close();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <>
      <Button variant="peligro" onClick={open}>
        <Trash2 aria-hidden className="size-5" />
        Eliminar
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-4 p-5">
          <h2 id={titleId} className="text-lg font-semibold">
            ¿Eliminar esta cuenta?
          </h2>
          <p className="text-sm text-neutral-600">
            Se borrarán para siempre la cuenta, sus datos personales y los de los integrantes que solo ella
            tutela. La alacena, los menús, las compras y
            las recetas de su hogar se borran solo si ninguna otra cuenta lo comparte. Escribe <strong className="break-all">{email}</strong> para confirmar.
          </p>
          <Field
            label="Correo de la cuenta"
            name="confirmEmail"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            value={confirmEmail}
            onChange={(event) => setConfirmEmail(event.target.value)}
            error={error?.fieldErrors?.confirmEmail?.[0] ?? (error?.fieldErrors ? undefined : error?.message)}
          />
          <div className="flex justify-end gap-3">
            <Button variant="fantasma" onClick={() => dialogRef.current?.close()} disabled={pending}>
              Cancelar
            </Button>
            <Button variant="peligro" onClick={submit} pending={pending} disabled={confirmEmail.trim() === ""}>
              Eliminar
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
