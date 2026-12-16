"use client";

import { useActionState } from "react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { signIn, type SignInState } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

/** Formulario de inicio de sesión (FR-001). El enlace al registro público (D9) está en la página. */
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
      <ErrorDialog error={error} />
      <Button type="submit" pending={pending} className="w-full">
        Iniciar sesión
      </Button>
    </form>
  );
}
