"use client";

import { useState, useTransition } from "react";
import { Bookmark, ChevronDown } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL } from "@/modules/menu/schemas";
import { saveSuggestedRecipe } from "../library-actions";
import type { SuggestedRecipe } from "../schemas";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

/** Receta propuesta por la IA: resumen, detalle plegable y botón para guardarla. */
export function SuggestedRecipeCard({ recipe, onSaved }: { recipe: SuggestedRecipe; onSaved: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { icon: Icon, chip } = MEAL_STYLE[recipe.meal];

  function save() {
    startTransition(async () => {
      const result = await saveSuggestedRecipe(recipe);
      if (result.ok) onSaved(result.data.id);
      else setError(result.error.message);
    });
  }

  return (
    <article className="card flex animate-fade-up flex-col gap-3 p-4">
      <div className="flex gap-3">
        <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${chip}`}>
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-[11px] font-bold tracking-wider text-neutral-400 uppercase">{MEAL_LABEL[recipe.meal]} · por persona</span>
          <span className="leading-snug font-semibold">{recipe.name}</span>
          <NutritionInline nutrition={recipe.nutrition} />
        </div>
      </div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex min-h-9 items-center gap-1 text-sm font-semibold text-ai">
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
        {open ? "Ocultar detalle" : "Ver ingredientes, pasos y recomendaciones"}
      </button>
      {open ? (
        <div className="flex flex-col gap-3 text-sm">
          <ul className="flex flex-col gap-1">
            {recipe.ingredients.map((item) => (
              <li key={item.name} className="flex justify-between gap-2">
                <span>{item.name}</span>
                <span className="text-neutral-500 tabular-nums">{qty.format(item.quantity)} {item.unit}</span>
              </li>
            ))}
          </ul>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 marker:font-bold marker:text-brand">
            {recipe.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
          {recipe.tips.length > 0 ? (
            <ul className="flex flex-col gap-1.5 rounded-2xl bg-ai-soft p-3 text-teal-900">
              {recipe.tips.map((tip) => <li key={tip}>✦ {tip}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      <Button variant="secundario" onClick={save} pending={pending}>
        {pending ? null : <Bookmark aria-hidden className="size-5" />}
        Guardar en mis recetas
      </Button>
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </article>
  );
}
