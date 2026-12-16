"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { MEAL_LABEL, MEALS, type Meal } from "@/modules/menu/schemas";
import { postJson } from "@/core/post-json";
import type { SuggestedRecipe } from "../schemas";
import { SuggestedRecipeCard } from "./SuggestedRecipeCard";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

/** Pide a la IA 3 recetas nuevas balanceadas para el hogar; cada una se puede guardar. */
export function AiRecipeSuggestions() {
  const router = useRouter();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [recipes, setRecipes] = useState<SuggestedRecipe[]>([]);
  const [state, setState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  async function suggest() {
    setState({ loading: true, error: null });
    const result = await postJson<{ recipes: SuggestedRecipe[] }>("/api/ai/sugerir-recetas", { meal });
    if (result.ok) {
      setRecipes(result.data.recipes);
      setState({ loading: false, error: null });
    } else {
      setState({ loading: false, error: result.error.message });
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral-600">
        La IA crea recetas nuevas pensadas para las metas, padecimientos y gustos de cada integrante, con porciones y pasos.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {[null, ...MEALS].map((option) => (
          <button key={option ?? "dia"} type="button" aria-pressed={meal === option} onClick={() => setMeal(option)}
            className={`pressable min-h-9 rounded-full px-3 text-sm font-semibold ${
              meal === option ? "bg-ai-gradient text-white shadow" : "bg-white text-neutral-600 ring-1 ring-black/5"
            }`}>
            {option ? MEAL_LABEL[option] : "Un día completo"}
          </button>
        ))}
      </div>
      <Button variant="ia" onClick={() => void suggest()} pending={state.loading} className="min-h-12 w-full">
        {state.loading ? null : <Sparkles aria-hidden className="size-5" />}
        {state.loading ? "Creando recetas…" : recipes.length > 0 ? "Sugerir otras" : "Sugerir recetas"}
      </Button>
      <ErrorDialog error={state.error} onClose={() => setState((current) => ({ ...current, error: null }))} />
      {state.loading ? (
        <div className="flex flex-col gap-3" aria-busy>
          {[0, 1, 2].map((row) => <div key={row} className="skeleton h-28 rounded-3xl" />)}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {recipes.map((recipe) => (
            <li key={recipe.name}>
              <SuggestedRecipeCard recipe={recipe} onSaved={(id) => router.push(`/recetas/${id}`)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
