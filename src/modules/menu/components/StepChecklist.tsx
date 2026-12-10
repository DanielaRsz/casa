"use client";

import { useState } from "react";
import { Check, ChefHat, RotateCcw } from "lucide-react";

/** Pasos de una receta que se tocan para marcarlos como hechos, con barra de avance. */
export function StepChecklist({ steps }: { steps: string[] }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const progress = Math.round((done.size / steps.length) * 100);
  const firstPending = steps.findIndex((_, index) => !done.has(index));
  const toggle = (index: number) =>
    setDone((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-500">
          <span className="flex items-center gap-1.5">
            <ChefHat aria-hidden className="size-4" />
            {done.size === steps.length ? "¡Listo! Buen provecho 🎉" : `Paso ${Math.min(done.size + 1, steps.length)} de ${steps.length}`}
          </span>
          {done.size > 0 ? (
            <button type="button" onClick={() => setDone(new Set())} className="flex min-h-8 items-center gap-1 rounded-full px-2 text-neutral-500 hover:bg-neutral-100">
              <RotateCcw aria-hidden className="size-3.5" /> Reiniciar
            </button>
          ) : null}
        </div>
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de la receta"
          className="h-2 overflow-hidden rounded-full bg-neutral-200">
          <div className="h-full rounded-full bg-brand-gradient transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <ol className="flex flex-col gap-2">
        {steps.map((step, index) => {
          const checked = done.has(index);
          const current = index === firstPending;
          return (
            <li key={index}>
              <button
                type="button"
                aria-pressed={checked}
                onClick={() => toggle(index)}
                className={`pressable flex w-full items-start gap-3 rounded-2xl p-3 text-left ${
                  checked ? "bg-emerald-50 text-neutral-500" : current ? "card ring-2 ring-brand/30" : "card"
                }`}
              >
                <span
                  aria-hidden
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    checked ? "bg-emerald-500 text-white" : current ? "bg-brand-gradient text-white" : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {checked ? <Check className="size-4" /> : index + 1}
                </span>
                <span className={`pt-1 text-[15px] leading-relaxed ${checked ? "line-through decoration-neutral-300" : ""}`}>{step}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
