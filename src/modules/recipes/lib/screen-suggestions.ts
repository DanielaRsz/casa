import { violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { isTextSafe } from "@/modules/menu/lib/text-safety";
import type { SuggestedRecipe } from "../schemas";

/**
 * Red de seguridad en el servidor para las recetas que sugiere la IA: una receta se descarta si
 * su nombre, un ingrediente o un paso contiene algo prohibido; una recomendación prohibida se
 * quita. Las restricciones (`blocked`) nunca se envían a la IA.
 */
export function screenSuggestions(recipes: readonly SuggestedRecipe[], blocked: readonly string[]): SuggestedRecipe[] {
  return recipes.flatMap((recipe) => {
    const unsafe =
      !isTextSafe(recipe.name, blocked) ||
      recipe.ingredients.some((ingredient) => violatesRestrictions(ingredient.name, [...blocked])) ||
      !recipe.steps.every((step) => isTextSafe(step, blocked));
    return unsafe ? [] : [{ ...recipe, tips: recipe.tips.filter((tip) => isTextSafe(tip, blocked)) }];
  });
}
