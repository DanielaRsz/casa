import { RecipeCard } from "@/modules/recipes/components/RecipeCard";
import type { SavedRecipe } from "@/modules/recipes/queries";

/** Recetas guardadas del usuario, en solo lectura (FR-026). */
export function ReadOnlyRecipes({ recipes }: { recipes: SavedRecipe[] }) {
  if (recipes.length === 0) {
    return <p className="text-sm text-neutral-500">No tiene recetas guardadas.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard recipe={recipe} />
        </li>
      ))}
    </ul>
  );
}
