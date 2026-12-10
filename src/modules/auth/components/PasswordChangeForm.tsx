"use client";

import { useActionState } from "react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { changePassword, type ChangePasswordState } from "../actions";

type Props = {
  /** `perfil`: no redirige al terminar y muestra una confirmación. */
  origen?: "primer-acceso" | "perfil";
};

/** Formulario para crear una contraseña propia (FR-003, FR-004). */
export function PasswordChangeForm({ origen = "primer-acceso" }: Props) {
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changePassword, null);
  const error = state && !state.ok ? state.error : null;
  const done = state?.ok === true;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="origen" value={origen} />
      <Field
        label="Nueva contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="Mínimo 8 caracteres, con al menos una letra y un número."
        error={error?.fieldErrors?.password?.[0]}
      />
      <Field
        label="Confirma la contraseña"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={error?.fieldErrors?.confirm?.[0]}
      />
      {error && !error.fieldErrors ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Contraseña actualizada.
        </p>
      ) : null}
      <Button type="submit" pending={pending} className="w-full">
        Guardar contraseña
      </Button>
    </form>
  );
}
