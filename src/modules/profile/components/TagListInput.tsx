"use client";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";

type Props = {
  label: string;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  max: number;
  placeholder?: string;
  suggestions?: string[];
  error?: string | undefined;
};

const CHIP = "inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm";

/** Lista de «chips» de texto: se agregan con Enter o con el botón y se quitan tocándolos. */
export function TagListInput({ label, hint, values, onChange, max, placeholder, suggestions = [], error }: Props) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const full = values.length >= max;
  const has = (text: string) => values.some((value) => value.toLocaleLowerCase("es-MX") === text.toLocaleLowerCase("es-MX"));

  function add(text: string) {
    const clean = text.trim().slice(0, 80);
    if (clean === "" || full || has(clean)) {
      setDraft("");
      return;
    }
    onChange([...values, clean]);
    setDraft("");
  }

  const pending = suggestions.filter((suggestion) => !has(suggestion));

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-neutral-800">
        {label} <span className="font-normal text-neutral-500">({values.length}/{max})</span>
      </label>
      {hint ? <p className="text-xs text-neutral-500">{hint}</p> : null}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          disabled={full}
          placeholder={full ? "Llegaste al máximo" : placeholder}
          enterKeyHint="done"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add(draft);
            }
          }}
          className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2.5 text-base focus:outline-2 focus:outline-brand"
        />
        <button
          type="button"
          aria-label={`Agregar a ${label}`}
          onClick={() => add(draft)}
          disabled={full || draft.trim() === ""}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white disabled:opacity-50"
        >
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {values.map((value) => (
            <li key={value}>
              <button
                type="button"
                aria-label={`Quitar ${value}`}
                onClick={() => onChange(values.filter((item) => item !== value))}
                className={`${CHIP} bg-brand-soft text-brand`}
              >
                {value}
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {pending.length > 0 && !full ? (
        <div className="flex flex-wrap gap-2">
          {pending.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => add(suggestion)}
              className={`${CHIP} border border-dashed border-neutral-300 text-neutral-600`}
            >
              <Plus aria-hidden className="size-4" />
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
