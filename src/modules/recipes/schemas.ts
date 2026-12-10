import { z } from "zod";
import { UNITS, type Unit } from "@/core/units";
import { MealSchema, NutritionSchema } from "@/modules/menu/schemas";

export const SaveRecipeSchema = z.object({ dishId: z.uuid({ error: "Platillo no válido." }) });
export const DeleteRecipeSchema = z.object({ id: z.uuid({ error: "Receta no válida." }) });

export type SavedIngredient = { name: string; normalized_name: string; quantity: number; unit: Unit };

export type NewSavedRecipe = {
  source_dish_id: string;
  name: string;
  ingredients: SavedIngredient[];
  steps: string[];
  servings: number;
};

/**
 * Copia independiente del platillo para el recetario (FR-024): ingredientes y pasos clonados,
 * de modo que regenerar o borrar el menú no la altera.
 */
export function toSavedRecipe(
  dish: { id: string; name: string; ingredients: SavedIngredient[] },
  steps: string[],
  householdSize: number,
): NewSavedRecipe {
  return {
    source_dish_id: dish.id,
    name: dish.name,
    ingredients: dish.ingredients.map(({ name, normalized_name, quantity, unit }) => ({ name, normalized_name, quantity, unit })),
    steps: [...steps],
    servings: Math.min(Math.max(Math.round(householdSize), 1), 8),
  };
}

// ---------------------------------------------------------------------------------------------
// Recetas manuales, de ejemplo y sugeridas por la IA
// ---------------------------------------------------------------------------------------------

export const RecipeIngredientInputSchema = z.object({
  name: z.string().trim().min(1, { error: "Escribe el nombre de cada ingrediente." }).max(80, { error: "Máximo 80 caracteres." }),
  quantity: z.coerce
    .number({ error: "Escribe la cantidad de cada ingrediente." })
    .positive({ error: "Las cantidades deben ser mayores que 0." })
    .max(10_000, { error: "La cantidad es demasiado grande." }),
  unit: z.enum(UNITS, { error: "Elige una unidad." }),
});

/** Receta escrita a mano. Los ingredientes son para `servings` personas. */
export const ManualRecipeSchema = z.object({
  name: z.string().trim().min(1, { error: "Escribe el nombre de la receta." }).max(120, { error: "Máximo 120 caracteres." }),
  meal: MealSchema.nullable().default(null),
  servings: z.coerce.number({ error: "Elige para cuántas personas." }).int().min(1, { error: "Mínimo 1 porción." }).max(8, { error: "Máximo 8 porciones." }),
  ingredients: z
    .array(RecipeIngredientInputSchema)
    .min(1, { error: "Agrega al menos un ingrediente." })
    .max(30, { error: "Máximo 30 ingredientes." }),
  steps: z
    .array(z.string())
    .transform((steps) => steps.map((step) => step.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(400, { error: "Cada paso debe tener máximo 400 caracteres." })).min(1, { error: "Escribe al menos un paso." }).max(20, { error: "Máximo 20 pasos." })),
});
export type ManualRecipeInput = z.input<typeof ManualRecipeSchema>;

/** Receta sugerida por la IA: ingredientes para UNA persona y nutrición por porción. Sin transformaciones (va a Gemini). */
export const SuggestedRecipeSchema = z.object({
  name: z.string().min(1).max(120),
  meal: MealSchema,
  ingredients: z.array(z.object({ name: z.string().min(1).max(80), quantity: z.number().positive().max(10_000), unit: z.enum(UNITS) })).min(1).max(20),
  steps: z.array(z.string().min(1).max(400)).min(1).max(12),
  tips: z.array(z.string().min(1).max(300)).max(5),
  nutrition: NutritionSchema,
});
export type SuggestedRecipe = z.infer<typeof SuggestedRecipeSchema>;

export const RecipeSuggestionsSchema = z.object({ recipes: z.array(SuggestedRecipeSchema).min(1).max(3) });

export const SuggestRecipesInputSchema = z.object({ meal: MealSchema.nullable().default(null) });

export const SaveExploreRecipeSchema = z.object({ slug: z.string().trim().min(1).max(160) });
