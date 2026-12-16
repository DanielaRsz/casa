"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { saveExploreRecipe } from "../library-actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

/** Guarda la receta de ejemplo en «Mis recetas»; la IA escribe la preparación paso a paso. */
export function SaveExploreButton({ slug, savedId }: { slug: string; savedId: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (savedId) {
    return (
      <Button variant="secundario" className="min-h-12 w-full" onClick={() => router.push(`/recetas/${savedId}`)}>
        Ver preparación en Mis recetas ✓
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Button variant="ia" className="min-h-12 w-full" pending={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await saveExploreRecipe({ slug });
            if (result.ok) router.push(`/recetas/${result.data.id}`);
            else setError(result.error.message);
          })
        }>
        {pending ? null : <Sparkles aria-hidden className="size-5" />}
        {pending ? "Escribiendo la preparación…" : "Guardar y ver paso a paso"}
      </Button>
      <p className="text-center text-xs text-neutral-500">La IA escribe los pasos una sola vez, adaptados a tu hogar.</p>
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </div>
  );
}
