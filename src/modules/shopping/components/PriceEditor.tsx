"use client";

import { useState, useTransition } from "react";
import { MoneyText, type PriceSource } from "@/core/ui/MoneyText";
import { formatMXN } from "@/core/money";
import { correctPrice } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { itemId: string; cents: number; source: PriceSource; editable: boolean };

/** Toca el precio para corregirlo; se recuerda para la próxima lista (FR-018, R10). */
export function PriceEditor({ itemId, cents, source, editable }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState((cents / 100).toFixed(2));
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!editable) {
    return <MoneyText cents={cents} source={source} className="text-sm" />;
  }
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} aria-label={`Corregir precio, ahora ${formatMXN(cents)}`}
        className="flex min-h-11 items-center text-left text-sm underline decoration-dotted underline-offset-4">
        <MoneyText cents={cents} source={source} />
      </button>
    );
  }

  function save() {
    startTransition(async () => {
      const result = await correctPrice({ itemId, lineTotal: value });
      if (!result.ok) {
        setMessage(result.error.fieldErrors?.lineTotal?.[0] ?? result.error.message);
        return;
      }
      setMessage(null);
      setEditing(false);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="flex items-center rounded-lg border border-neutral-300 px-2">
          <span aria-hidden className="text-neutral-500">$</span>
          <input value={value} onChange={(event) => setValue(event.target.value)} inputMode="decimal" autoFocus
            aria-label="Precio pagado" enterKeyHint="done" className="w-20 bg-transparent px-1 py-2 text-base outline-none"
            onKeyDown={(event) => { if (event.key === "Enter") save(); }} />
        </span>
        <button type="button" onClick={save} disabled={pending} className="min-h-11 rounded-lg bg-brand px-3 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "…" : "Guardar"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="min-h-11 px-2 text-sm text-neutral-600">
          Cancelar
        </button>
      </div>
      <ErrorDialog error={message} onClose={() => setMessage(null)} />
    </div>
  );
}
