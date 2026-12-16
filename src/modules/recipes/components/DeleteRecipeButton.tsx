"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { deleteRecipe } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

/** Elimina la receta guardada (redirige a /recetas al terminar). */
export function DeleteRecipeButton({ id, name }: { id: string; name: string }) {
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-1">
      <ConfirmDialog
        triggerLabel={
          <>
            <Trash2 aria-hidden className="size-5" />
            Eliminar
          </>
        }
        triggerVariant="peligro"
        variant="peligro"
        title="¿Eliminar esta receta?"
        description={`«${name}» se quitará de tus recetas guardadas. Tu menú no cambia.`}
        confirmLabel="Eliminar"
        onConfirm={async () => {
          const result = await deleteRecipe({ id });
          if (result && !result.ok) {
            setError(result.error.message);
          }
        }}
      />
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </div>
  );
}
