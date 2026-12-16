"use client";

import { ErrorState } from "@/core/ui/ErrorState";
import "./globals.css";

/**
 * Último recurso: falló el layout raíz. Reemplaza todo el documento, por eso define `<html>`,
 * `<body>` y carga los estilos globales. Nunca muestra trazas técnicas.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es-MX">
      <body>
        <title>Algo salió mal · HomeOps AI</title>
        <main className="flex min-h-dvh flex-col justify-center">
          <ErrorState
            title="La app no pudo iniciar"
            message="No se perdió ningún dato."
            why="Hubo un problema al cargar la aplicación: casi siempre la conexión o el servidor que no respondió."
            todo={["Revisa tu conexión.", "Pulsa «Reintentar» o recarga la página en unos minutos."]}
            onRetry={retry}
          />
        </main>
      </body>
    </html>
  );
}
