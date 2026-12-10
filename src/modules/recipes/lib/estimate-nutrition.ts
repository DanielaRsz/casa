import { findFood, scaleNutrition, toGrams } from "@/modules/foods/catalog";
import { roundNutrition, ZERO_NUTRITION } from "@/modules/menu/lib/nutrition";
import type { Nutrition } from "@/modules/menu/schemas";
import type { Unit } from "@/core/units";

export type NutritionEstimate = {
  /** Por porción; null si ningún ingrediente se pudo calcular. */
  perServing: Nutrition | null;
  matched: number;
  /** Ingredientes sin datos (no están en el catálogo o su unidad no tiene peso conocido). */
  missing: string[];
};

/** Estima la nutrición por porción sumando los ingredientes que están en el catálogo. */
export function estimateNutrition(ingredients: { name: string; quantity: number; unit: Unit }[], servings: number): NutritionEstimate {
  const total = { ...ZERO_NUTRITION };
  const missing: string[] = [];
  let matched = 0;
  for (const ingredient of ingredients) {
    const food = findFood(ingredient.name);
    const grams = food ? toGrams(ingredient.quantity, ingredient.unit, food.pieceG) : null;
    if (!food || grams === null || !Number.isFinite(grams) || grams <= 0) {
      if (ingredient.name.trim()) missing.push(ingredient.name.trim());
      continue;
    }
    matched += 1;
    const part = scaleNutrition(food.per100, grams);
    total.kcal += part.kcal;
    total.protein_g += part.protein_g;
    total.carbs_g += part.carbs_g;
    total.fat_g += part.fat_g;
    total.fiber_g += part.fiber_g;
  }
  const divisor = Math.max(servings, 1);
  return {
    perServing:
      matched === 0
        ? null
        : roundNutrition({
            kcal: total.kcal / divisor,
            protein_g: total.protein_g / divisor,
            carbs_g: total.carbs_g / divisor,
            fat_g: total.fat_g / divisor,
            fiber_g: total.fiber_g / divisor,
          }),
    matched,
    missing,
  };
}
