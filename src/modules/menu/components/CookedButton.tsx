"use client";

import { useState } from "react";
import { CheckCircle2, CookingPot } from "lucide-react";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { markCooked } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { dishId: string; cooked: boolean };

/** «Ya lo cociné»: descuenta los ingredientes de la alacena (FR-022). No se revierte (A5). */
export function CookedButton({ dishId, cooked }: Props) {
  const [error, setError] = useState<string | null>(null);

  if (cooked) {
    return (
      <p className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-neutral-100 text-neutral-600">
        <CheckCircle2 aria-hidden className="size-5" />
        Cocinado
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <ConfirmDialog
        triggerLabel={
          <>
            <CookingPot aria-hidden className="size-5" />
            Ya lo cociné
          </>
        }
        triggerVariant="primario"
        title="¿Ya lo cocinaste?"
        description="Se descontarán los ingredientes de tu alacena. Esta acción no se puede deshacer."
        confirmLabel="Sí, ya lo cociné"
        onConfirm={async () => {
          const result = await markCooked({ dishId });
          setError(result.ok ? null : result.error.message);
        }}
      />
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </div>
  );
}
