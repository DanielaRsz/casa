"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/core/ui/Button";

type Props = { email: string; password: string; onDone: () => void };

/** Muestra la credencial temporal UNA sola vez, para copiarla y entregarla fuera de la app. */
export function CredentialNotice({ email, password, onDone }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`Correo: ${email}\nContraseña temporal: ${password}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
      <p className="font-semibold">Cuenta lista. Copia la credencial ahora; no se volverá a mostrar.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-emerald-700">Correo</dt>
        <dd className="break-all">{email}</dd>
        <dt className="text-emerald-700">Contraseña</dt>
        <dd className="font-mono break-all">{password}</dd>
      </dl>
      <p className="text-xs text-emerald-800">
        Entrégala por un medio privado (en persona o mensaje directo). Al entrar, deberá cambiarla.
      </p>
      <div className="flex gap-2">
        <Button variant="secundario" onClick={copy} className="flex-1">
          {copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          {copied ? "Copiada" : "Copiar"}
        </Button>
        <Button variant="fantasma" onClick={onDone} className="flex-1">
          Listo
        </Button>
      </div>
    </div>
  );
}
