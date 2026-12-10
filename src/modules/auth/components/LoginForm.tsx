"use client";

import { useActionState } from "react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { signIn, type SignInState } from "../actions";

/** Formulario de inicio de sesión (FR-001). Sin enlace de registro: las cuentas las crea el superadministrador. */
export function LoginForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, null);
  const error = state && !state.ok ? state.error : null;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        required
        error={error?.fieldErrors?.email?.[0]}
      />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={error?.fieldErrors?.password?.[0]}
      />
      {error && !error.fieldErrors ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : null}
      <Button type="submit" pending={pending} className="w-full">
        Iniciar sesión
      </Button>
    </form>
  );
}
