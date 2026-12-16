"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { markPurchased } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { itemId: string; name: string; purchased: boolean; disabled?: boolean };

/** Casilla de 44 px: marca el producto como comprado y lo pasa a la alacena (FR-021). */
export function PurchaseCheckbox({ itemId, name, purchased, disabled = false }: Props) {
  const [optimistic, setOptimistic] = useOptimistic(purchased);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle() {
    if (optimistic || disabled) {
      return; // Comprado no se revierte: el producto ya se agregó a la alacena.
    }
    startTransition(async () => {
      setOptimistic(true);
      const result = await markPurchased({ itemId });
      setError(result.ok ? null : result.error.message);
    });
  }

  return (
    <div className="flex flex-col items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={optimistic}
        aria-label={`Comprado: ${name}`}
        onClick={toggle}
        disabled={disabled && !optimistic}
        className="flex size-11 items-center justify-center"
      >
        <span
          className={`flex size-7 items-center justify-center rounded-lg border-2 ${
            optimistic ? "border-emerald-600 bg-emerald-600 text-white" : "border-neutral-400 bg-white"
          }`}
        >
          {optimistic ? <Check aria-hidden className="size-5" strokeWidth={3} /> : null}
        </span>
      </button>
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </div>
  );
}
