"use client";

import { useEffect, useState } from "react";
import { Spinner } from "@/core/ui/Spinner";

const STAGES = [
  { from: 0, text: "Revisando tu alacena…" },
  { from: 6, text: "Creando tus 45 platillos…" },
  { from: 35, text: "Ajustando a tu presupuesto…" },
  { from: 60, text: "Revisando tus restricciones…" },
  { from: 80, text: "Últimos detalles…" },
];

/** Progreso por etapas con el tiempo transcurrido (SC-007: puede tardar hasta 90 s). */
export function GenerationProgress() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  const stage = [...STAGES].reverse().find((item) => seconds >= item.from) ?? STAGES[0];

  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 rounded-2xl bg-brand-soft p-6 text-center">
      <Spinner className="size-10 text-brand" label="Generando menú…" />
      <p className="text-base font-medium">{stage?.text}</p>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white">
        <div
          className="h-full rounded-full bg-brand transition-[width] duration-1000"
          style={{ width: `${Math.min(95, (seconds / 90) * 100)}%` }}
        />
      </div>
      <p className="text-sm text-neutral-600">
        {seconds} s · Puede tardar hasta 90 segundos; no cierres la app.
      </p>
    </div>
  );
}
