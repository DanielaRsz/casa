"use client";

import { ErrorState } from "@/core/ui/ErrorState";

/** Error global de la zona autenticada: mensaje en español, sin trazas técnicas (constitución IV). */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorState
      message="No pudimos cargar esta pantalla. Revisa tu conexión e intenta de nuevo."
      onRetry={reset}
      backHref="/"
    />
  );
}
