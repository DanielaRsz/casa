"use client";

import { useState, useTransition } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import type { ActionError } from "@/core/result";
import { createUser } from "../actions";
import { generateTempPassword } from "../lib/temp-password";
import { CredentialNotice } from "./CredentialNotice";

/** Alta de una cuenta con contraseña temporal (FR-002). */
export function CreateUserForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ActionError | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createUser({ email, tempPassword: password });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setCreated({ email: email.trim().toLowerCase(), password });
      setEmail("");
      setPassword("");
    });
  }

  if (created) {
    return <CredentialNotice {...created} onDone={() => setCreated(null)} />;
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-neutral-200 p-4" noValidate>
      <h2 className="text-base font-semibold">Crear cuenta</h2>
      <Field
        label="Correo"
        name="email"
        type="email"
        inputMode="email"
        autoCapitalize="none"
        autoComplete="off"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={error?.fieldErrors?.email?.[0]}
      />
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field
            label="Contraseña temporal"
            name="tempPassword"
            type="text"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error?.fieldErrors?.tempPassword?.[0]}
          />
        </div>
        <Button variant="secundario" onClick={() => setPassword(generateTempPassword())} className="mb-[1px]">
          Generar
        </Button>
      </div>
      {error && !error.fieldErrors ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      ) : null}
      <Button type="submit" pending={pending}>
        <UserPlus aria-hidden className="size-5" />
        Crear cuenta
      </Button>
    </form>
  );
}
