import { fail, ok, type ActionResult } from "@/core/result";
import type { Unit } from "@/core/units";
import { assertDishOwner } from "./assert-dish-owner";
import { checkRecipeRequest, generateScreenedRecipe } from "./safe-recipe";

export type DishForRecipe = {
  id: string;
  household_id: string;
  name: string;
  ingredients: { name: string; quantity: number; unit: Unit }[];
  recipe_steps: string[] | null;
  /**
   * Recomendaciones guardadas. `null` = aún no se generan; `undefined` = la base de datos todavía
   * no tiene la columna (no se regeneran).
   */
  recipe_tips?: string[] | null;
  household_size: number;
};

/** Dependencias inyectables (Supabase y Gemini) para poder probar sin red. */
export type RecipeDeps = {
  loadDish: (dishId: string) => Promise<DishForRecipe | null>;
  /** Restricciones privadas (alergias, padecimientos, rechazos). Se usan para validar; nunca van a la IA. */
  loadBlocked: () => Promise<string[]>;
  /**
   * Solo lo médico (alergias, restricciones y padecimientos de todo el hogar). Sin esta función se
   * usa `loadBlocked` completo, que es más estricto.
   */
  loadMedical?: () => Promise<string[]>;
  consumeQuota: () => Promise<ActionResult<number>>;
  generate: (prompt: string) => Promise<ActionResult<{ steps: string[]; tips?: string[] }>>;
  saveSteps: (dishId: string, steps: string[], tips?: string[]) => Promise<boolean>;
};

export type RecipeResult = { dish: DishForRecipe; steps: string[]; tips: string[] };

/**
 * Devuelve los pasos y las recomendaciones de la receta de un platillo, generándolos una sola vez
 * (FR-017). `householdId` es el hogar de quien lo pide. `assertDishOwner` va ANTES de todo: un platillo de otro hogar da `PROHIBIDO` sin consumir
 * cuota ni llamar a Gemini (FR-030). Si ya hay pasos pero faltan recomendaciones, se generan y se
 * conservan los pasos que ya se tenían.
 *
 * Después se valida el platillo contra las restricciones privadas ACTUALES del hogar
 * (`checkRecipeRequest`), aunque el usuario lo haya aceptado antes o ya tenga pasos guardados:
 * si un ingrediente choca, se devuelve un mensaje neutral sin consumir cuota, sin llamar a Gemini
 * y sin guardar ni devolver la receta.
 */
export async function ensureRecipeSteps(householdId: string | null, dishId: string, deps: RecipeDeps): Promise<ActionResult<RecipeResult>> {
  const dish = await deps.loadDish(dishId);
  if (!dish) {
    return fail("NO_ENCONTRADO");
  }
  const owner = assertDishOwner(dish, householdId);
  if (!owner.ok) {
    return owner;
  }
  const blocked = await deps.loadBlocked();
  const medical = deps.loadMedical ? await deps.loadMedical() : blocked;
  const input = { dishName: dish.name, householdSize: dish.household_size, ingredients: dish.ingredients };
  const request = checkRecipeRequest(input, medical);
  if (!request.ok) {
    return request;
  }
  const hasSteps = dish.recipe_steps !== null && dish.recipe_steps.length > 0;
  if (hasSteps && dish.recipe_tips !== null) {
    return ok({ dish, steps: dish.recipe_steps ?? [], tips: dish.recipe_tips ?? [] });
  }

  const quota = await deps.consumeQuota();
  if (!quota.ok) {
    return quota;
  }
  // Privacidad (Fase 0): el prompt NO lleva restricciones ni salud; la respuesta se valida aquí
  // contra ellas y, si no pasa, se pide otra sin decir por qué (generateScreenedRecipe).
  const generated = await generateScreenedRecipe(deps.generate, input, blocked, hasSteps ? dish.recipe_steps : null, medical);
  if (!generated.ok) {
    return generated;
  }
  const { steps, tips } = generated.data;
  const saved = tips ? await deps.saveSteps(dish.id, steps, tips) : await deps.saveSteps(dish.id, steps);
  if (!saved) {
    return fail("ERROR_INESPERADO");
  }
  return ok({ dish: { ...dish, recipe_steps: steps, recipe_tips: tips ?? null }, steps, tips: tips ?? [] });
}
