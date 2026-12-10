import type { ReactNode } from "react";

/**
 * Marco móvil (constitución II): en el iPhone ocupa toda la pantalla; en escritorio la app se ve
 * centrada en una columna `max-w-md`, con sombra y bordes. No existe un diseño de escritorio aparte.
 */
export function MobileFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col overflow-x-clip bg-canvas md:border-x md:border-neutral-300/60 md:shadow-2xl">
      {children}
    </div>
  );
}
