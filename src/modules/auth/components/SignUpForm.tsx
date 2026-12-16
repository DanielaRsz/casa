"use client";

import { useActionState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { signUp, type SignUpState } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

/** Formulario de registro público (D9). */
export function SignUpForm() {
  const [state, action, pending] = useActionState<SignUpState, FormData>(signUp, null);
  const error = state && !state.ok ? state.error : null;

  if (state?.ok) {
    return (
      <section role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-brand-soft p-5 text-center">
        <MailCheck aria-hidden className="size-8 text-brand" />
        <h2 className="font-semibold">Revisa tu correo</h2>
        <p className="text-sm text-neutral-700">
          Te enviamos un enlace para confirmar tu cuenta. Ábrelo en este mismo dispositivo para entrar.
        </p>
        <Link href="/login" className="min-h-11 px-4 py-2 text-sm font-semibold text-brand underline">
          Volver a iniciar sesión
        </Link>
      </section>
    );
  }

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
        autoComplete="new-password"
        required
        error={error?.fieldErrors?.password?.[0]}
      />
      <Field
        label="Confirma tu contraseña"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={error?.fieldErrors?.confirm?.[0]}
      />
      <p className="-mt-2 text-xs text-neutral-500">Mínimo 8 caracteres, con al menos una letra y un número.</p>
      <ErrorDialog error={error} />
      <Button type="submit" pending={pending} className="w-full">
        Crear mi cuenta
      </Button>
    </form>
  );
}
