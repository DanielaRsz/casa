import { fail, ok, type ActionResult } from "@/core/result";
import { ensureRecipeSteps, type RecipeDeps } from "@/modules/menu/lib/ensure-recipe-steps";
import { toSavedRecipe, type NewSavedRecipe, type SavedIngredient } from "../schemas";

export type SaveRecipeDeps = RecipeDeps & {
  /** Ingredientes completos del platillo (con `normalized_name`). */
  loadIngredients: (dishId: string) => Promise<SavedIngredient[]>;
  findSaved: (dishId: string) => Promise<string | null>;
  insertSaved: (recipe: NewSavedRecipe) => Promise<string | null>;
};

/**
 * Guarda una copia del platillo en el recetario. Los pasos se obtienen con `ensureRecipeSteps`,
 * que verifica la propiedad ANTES de todo: un platillo ajeno da `PROHIBIDO` sin generar, sin
 * consumir cuota y sin insertar (FR-030). Guardar dos veces devuelve la receta existente.
 */
export async function saveRecipeCore(householdId: string | null, dishId: string, deps: SaveRecipeDeps): Promise<ActionResult<{ id: string }>> {
  const recipe = await ensureRecipeSteps(householdId, dishId, deps);
  if (!recipe.ok) {
    return recipe;
  }
  const existing = await deps.findSaved(dishId);
  if (existing) {
    return ok({ id: existing });
  }
  const { dish, steps } = recipe.data;
  const ingredients = await deps.loadIngredients(dishId);
  const id = await deps.insertSaved(toSavedRecipe({ id: dish.id, name: dish.name, ingredients }, steps, dish.household_size));
  return id ? ok({ id }) : fail("ERROR_INESPERADO");
}
