"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/core/ui/Button";
import { MacroBar, NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL, MEALS, type Meal } from "@/modules/menu/schemas";
import type { ActionError } from "@/core/result";
import { createManualRecipe } from "../library-actions";
import { estimateNutrition } from "../lib/estimate-nutrition";
import { IngredientRows, newIngredient, type IngredientDraft } from "./IngredientRows";
import { StepsEditor } from "./StepsEditor";

const INPUT = "w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-base shadow-sm focus:outline-2 focus:outline-brand";
const CHIP = "pressable min-h-10 rounded-full px-3 text-sm font-semibold";

/** Alta de una receta propia: nombre, comida, porciones, ingredientes y pasos. */
export function ManualRecipeForm({ defaultServings }: { defaultServings: number }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [meal, setMeal] = useState<Meal | null>(null);
  const [servings, setServings] = useState(defaultServings);
  const [rows, setRows] = useState<IngredientDraft[]>([newIngredient(), newIngredient()]);
  const [steps, setSteps] = useState<string[]>([""]);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();

  const filled = rows.filter((row) => row.name.trim() !== "");
  const estimate = useMemo(
    () => estimateNutrition(filled.map((row) => ({ name: row.name, quantity: Number(row.quantity.replace(",", ".")) || 0, unit: row.unit })), servings),
    [filled, servings],
  );
  const messages = error?.fieldErrors ? Object.values(error.fieldErrors).flat() : error ? [error.message] : [];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createManualRecipe({
        name, meal, servings, steps,
        ingredients: filled.map((row) => ({ name: row.name, quantity: row.quantity.replace(",", "."), unit: row.unit })),
      });
      if (result.ok) router.push(`/recetas/${result.data.id}`);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <section className="card flex flex-col gap-4 p-4">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Nombre de la receta
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Ej. Tacos de pollo con nopales" className={INPUT} />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">¿Para qué comida?</span>
          <div className="flex flex-wrap gap-1.5">
            {[null, ...MEALS].map((option) => (
              <button key={option ?? "cualquiera"} type="button" aria-pressed={meal === option} onClick={() => setMeal(option)}
                className={`${CHIP} ${meal === option ? "bg-brand-gradient text-white shadow" : "bg-neutral-100 text-neutral-600"}`}>
                {option ? MEAL_LABEL[option] : "Cualquiera"}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">Porciones</span>
          <div className="flex items-center gap-2 rounded-full bg-neutral-100 p-1">
            <button type="button" aria-label="Menos porciones" onClick={() => setServings(Math.max(1, servings - 1))} className="size-9 rounded-full bg-white text-lg font-bold shadow-sm">−</button>
            <span className="w-8 text-center text-lg font-bold tabular-nums">{servings}</span>
            <button type="button" aria-label="Más porciones" onClick={() => setServings(Math.min(8, servings + 1))} className="size-9 rounded-full bg-white text-lg font-bold shadow-sm">+</button>
          </div>
        </div>
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-base font-bold">Ingredientes (para {servings} {servings === 1 ? "porción" : "porciones"})</h2>
        <IngredientRows rows={rows} onChange={setRows} />
        {estimate.perServing ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-brand-soft p-3">
            <span className="text-xs font-bold text-brand-dark">Nutrición estimada por porción</span>
            <NutritionInline nutrition={estimate.perServing} />
            <MacroBar nutrition={estimate.perServing} />
            {estimate.missing.length > 0 ? (
              <span className="text-[11px] text-neutral-500">Sin datos de: {estimate.missing.join(", ")} (usa g, kg, ml o l, o elige del catálogo).</span>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="text-base font-bold">Preparación</h2>
        <StepsEditor steps={steps} onChange={setSteps} />
      </section>

      {messages.length > 0 ? (
        <ul role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {[...new Set(messages)].map((message) => <li key={message}>{message}</li>)}
        </ul>
      ) : null}
      <Button type="submit" pending={pending} className="min-h-14 w-full text-lg">Guardar receta</Button>
    </form>
  );
}
