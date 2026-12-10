import { normalizeName } from "@/core/normalize";
import type { Unit } from "@/core/units";
import { SAMPLE_MENUS } from "@/modules/menu/samples/data";
import { MEALS, type Meal, type Nutrition } from "@/modules/menu/schemas";

/** Receta del catálogo de ejemplo: ingredientes para UNA persona y nutrición por porción. */
export type ExploreRecipe = {
  slug: string;
  name: string;
  meal: Meal;
  /** Menús de ejemplo en los que aparece. */
  collections: { id: string; title: string }[];
  ingredients: { name: string; quantity: number; unit: Unit }[];
  nutrition: Nutrition;
};

export function slugify(name: string): string {
  return normalizeName(name).replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function build(): ExploreRecipe[] {
  const bySlug = new Map<string, ExploreRecipe>();
  for (const sample of SAMPLE_MENUS) {
    for (const meal of MEALS) {
      for (const dish of sample[meal]) {
        const slug = slugify(dish.name);
        const existing = bySlug.get(slug);
        if (existing) {
          existing.collections.push({ id: sample.id, title: sample.title });
          continue;
        }
        bySlug.set(slug, {
          slug,
          name: dish.name,
          meal,
          collections: [{ id: sample.id, title: sample.title }],
          ingredients: dish.ingredients.map(([name, quantity, unit]) => ({ name, quantity, unit })),
          nutrition: dish.nutrition,
        });
      }
    }
  }
  return [...bySlug.values()];
}

/** Todas las recetas de los menús de ejemplo, sin repetir. */
export const EXPLORE_RECIPES: readonly ExploreRecipe[] = build();

export function findExploreRecipe(slug: string): ExploreRecipe | undefined {
  return EXPLORE_RECIPES.find((recipe) => recipe.slug === slug);
}

/** Cantidad para `servings` personas: piezas completas; gramos y mililitros redondeados. */
export function scaleQuantity(quantity: number, unit: Unit, servings: number): number {
  const total = quantity * servings;
  return unit === "pieza" || unit === "paquete" ? Math.ceil(total - 1e-9) : Math.round(total);
}
