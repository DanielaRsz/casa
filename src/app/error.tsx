"use client";

import { ErrorState } from "@/core/ui/ErrorState";

/** Error en las pantallas fuera de la zona autenticada (inicio de sesión, registro). Sin trazas técnicas. */
export default function RootError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col justify-center">
      <ErrorState
        title="No pudimos abrir esta pantalla"
        message="No se perdió ningún dato."
        why="Puede ser la conexión a internet o que el servidor no respondió a tiempo."
        todo={["Revisa tu conexión.", "Pulsa «Reintentar» o recarga la página."]}
        onRetry={retry}
        backHref="/login"
      />
    </main>
  );
}
