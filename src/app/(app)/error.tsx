"use client";

import { ErrorState } from "@/core/ui/ErrorState";

/**
 * Error global de la zona autenticada: explicación en español, sin trazas técnicas
 * (constitución IV). `retry` vuelve a pedir los datos de la pantalla (Next.js 16.2+).
 */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorState
      title="No pudimos cargar esta pantalla"
      message="Tus datos están a salvo; solo falló al mostrarlos."
      why="Casi siempre es la conexión a internet o que el servidor tardó en responder. A veces también pasa justo después de una actualización de la app."
      todo={["Revisa tu conexión.", "Pulsa «Reintentar».", "Si se repite, vuelve al inicio y entra de nuevo a esta sección."]}
      onRetry={retry}
      backHref="/"
    />
  );
}
