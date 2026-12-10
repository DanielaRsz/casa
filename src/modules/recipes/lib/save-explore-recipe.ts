import { checkRecipeRequest, generateScreenedRecipe } from "@/modules/menu/lib/safe-recipe";
import { medicalBlocked, privateBlocked, type PrivateProfile } from "@/modules/profile/ai-context";
import { fail, ok, type ActionResult } from "@/core/result";
import type { Unit } from "@/core/units";
import type { Meal, Nutrition } from "@/modules/menu/schemas";

type Ingredient = { name: string; quantity: number; unit: Unit };

export type ExploreRecipeToSave = { name: string; ingredients: Ingredient[]; nutrition: Nutrition; meal: Meal };

export type NewExploreRecipe = ExploreRecipeToSave & { steps: string[]; tips: string[]; servings: number };

/** Dependencias inyectables (Supabase y Gemini) para poder probar sin red. */
export type SaveExploreDeps = {
  consumeQuota: () => Promise<ActionResult<number>>;
  generate: (prompt: string) => Promise<ActionResult<{ steps: string[]; tips?: string[] }>>;
  insert: (recipe: NewExploreRecipe) => Promise<string | null>;
};

/**
 * Guarda en «Mis recetas» un platillo de los menús de ejemplo (ingredientes ya escalados al hogar).
 *
 * Que el usuario lo elija no basta: ANTES de consumir cuota o de llamar a Gemini, el nombre y cada
 * ingrediente se validan contra las restricciones médicas privadas del hogar (todas las personas
 * para quienes se cocina). Si algo choca, se devuelve un mensaje neutral, no sale ninguna solicitud
 * y no se guarda nada.
 */
export async function saveExploreRecipeCore(
  profile: PrivateProfile,
  recipe: ExploreRecipeToSave,
  servings: number,
  deps: SaveExploreDeps,
): Promise<ActionResult<{ id: string }>> {
  const medical = medicalBlocked(profile);
  const input = { dishName: recipe.name, householdSize: servings, ingredients: recipe.ingredients };
  const request = checkRecipeRequest(input, medical);
  if (!request.ok) {
    return request;
  }
  const quota = await deps.consumeQuota();
  if (!quota.ok) {
    return quota;
  }
  // Privacidad (Fase 0): sin integrantes, salud ni restricciones en el prompt; la respuesta se
  // valida contra ellas en el servidor.
  const generated = await generateScreenedRecipe(deps.generate, input, privateBlocked(profile), null, medical);
  if (!generated.ok) {
    return generated;
  }
  const id = await deps.insert({ ...recipe, servings, steps: generated.data.steps, tips: generated.data.tips ?? [] });
  return id ? ok({ id }) : fail("ERROR_INESPERADO");
}
