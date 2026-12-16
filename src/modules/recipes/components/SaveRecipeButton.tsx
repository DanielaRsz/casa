"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { saveRecipe } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { dishId: string; saved: boolean };

/** «Guardar receta» → copia independiente en el recetario (FR-024). */
export function SaveRecipeButton({ dishId, saved: initialSaved }: Props) {
  const [saved, setSaved] = useState(initialSaved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    startTransition(async () => {
      const result = await saveRecipe({ dishId });
      setSaved(result.ok);
      setError(result.ok ? null : result.error.message);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="secundario" onClick={save} pending={pending} disabled={saved}>
        {saved ? <BookmarkCheck aria-hidden className="size-5 text-emerald-600" /> : <Bookmark aria-hidden className="size-5" />}
        {saved ? "Guardada ✓" : "Guardar receta"}
      </Button>
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </div>
  );
}
