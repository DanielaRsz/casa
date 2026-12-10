import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { normalizeName } from "@/core/normalize";
import type { Unit } from "@/core/units";
import type { Meal, Nutrition } from "@/modules/menu/schemas";
import type { RecipeOrigin } from "../queries";

export type RecipeRow = {
  name: string;
  ingredients: { name: string; quantity: number; unit: Unit }[];
  steps: string[];
  servings: number;
  nutrition: Nutrition | null;
  tips: string[] | null;
  meal: Meal | null;
  origin: RecipeOrigin;
};

/**
 * Inserta una receta en el recetario. Si aún no se aplica la migración del recetario, se guarda
 * sin nutrición, recomendaciones ni comida (columnas inexistentes: 42703 / PGRST204).
 */
export async function insertRecipe(supabase: SupabaseServerClient, row: RecipeRow): Promise<string | null> {
  const base = {
    name: row.name,
    ingredients: row.ingredients.map((item) => ({ ...item, normalized_name: normalizeName(item.name) })),
    steps: row.steps,
    servings: Math.min(Math.max(Math.round(row.servings), 1), 8),
  };
  const insert = (values: object) => supabase.from("saved_recipes").insert(values).select("id").single();
  let { data, error } = await insert({ ...base, nutrition: row.nutrition, tips: row.tips, meal: row.meal, origin: row.origin });
  if (error?.code === "42703" || error?.code === "PGRST204") {
    ({ data, error } = await insert(base));
  }
  return error || typeof data?.id !== "string" ? null : data.id;
}
