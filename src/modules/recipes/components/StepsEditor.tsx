"use client";

import { Plus, X } from "lucide-react";

type Props = { steps: string[]; onChange: (steps: string[]) => void };

/** Lista editable de pasos de la receta. */
export function StepsEditor({ steps, onChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2">
        {steps.map((step, index) => (
          <li key={index} className="flex items-start gap-2">
            <span aria-hidden className="mt-2 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-bold text-white">
              {index + 1}
            </span>
            <textarea aria-label={`Paso ${index + 1}`} value={step} rows={2} maxLength={400} placeholder="Describe este paso…"
              onChange={(event) => onChange(steps.map((item, i) => (i === index ? event.target.value : item)))}
              className="min-w-0 flex-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-base shadow-sm focus:outline-2 focus:outline-brand" />
            <button type="button" aria-label={`Quitar paso ${index + 1}`} disabled={steps.length === 1}
              onClick={() => onChange(steps.filter((_, i) => i !== index))}
              className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 disabled:opacity-30">
              <X aria-hidden className="size-5" />
            </button>
          </li>
        ))}
      </ol>
      {steps.length < 20 ? (
        <button type="button" onClick={() => onChange([...steps, ""])}
          className="pressable flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-300 text-sm font-semibold text-neutral-600 hover:border-brand hover:text-brand">
          <Plus aria-hidden className="size-4" /> Agregar paso
        </button>
      ) : null}
    </div>
  );
}
