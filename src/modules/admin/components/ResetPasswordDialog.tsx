"use client";

import { useId, useRef, useState, useTransition } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import type { ActionError } from "@/core/result";
import { resetUserPassword } from "../actions";
import { generateTempPassword } from "../lib/temp-password";
import { CredentialNotice } from "./CredentialNotice";

type Props = { userId: string; email: string };

/** Restablece la contraseña con una nueva temporal y la muestra una vez para copiarla. */
export function ResetPasswordDialog({ userId, email }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ActionError | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function open() {
    setPassword(generateTempPassword());
    setError(null);
    setDone(false);
    dialogRef.current?.showModal();
  }

  function submit() {
    startTransition(async () => {
      const result = await resetUserPassword({ userId, tempPassword: password });
      if (result.ok) {
        setDone(true);
      } else {
        setError(result.error);
      }
    });
  }

  const close = () => dialogRef.current?.close();

  return (
    <>
      <Button variant="secundario" onClick={open}>
        <KeyRound aria-hidden className="size-5" />
        Restablecer
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-0 backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-4 p-5">
          <h2 id={titleId} className="text-lg font-semibold">
            Restablecer contraseña
          </h2>
          {done ? (
            <CredentialNotice email={email} password={password} onDone={close} />
          ) : (
            <>
              <p className="text-sm text-neutral-600">
                {email} deberá crear una contraseña nueva la próxima vez que entre.
              </p>
              <Field
                label="Contraseña temporal"
                name="tempPassword"
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                error={error?.fieldErrors?.tempPassword?.[0] ?? (error?.fieldErrors ? undefined : error?.message)}
              />
              <div className="flex justify-end gap-3">
                <Button variant="fantasma" onClick={close} disabled={pending}>
                  Cancelar
                </Button>
                <Button onClick={submit} pending={pending}>
                  Restablecer
                </Button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
