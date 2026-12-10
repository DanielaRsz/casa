import "server-only";
import { z } from "zod";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { UNITS } from "@/core/units";
import { dataScope } from "@/modules/household/scope";
import { MealSchema, NutritionSchema } from "@/modules/menu/schemas";

export const RECIPE_ORIGINS = ["menu", "manual", "ejemplo", "ia"] as const;
export type RecipeOrigin = (typeof RECIPE_ORIGINS)[number];

const RecipeSchema = z.object({
  id: z.string(),
  household_id: z.string(),
  /** Quien la guardó; null si su cuenta se eliminó (las recetas son del hogar). */
  user_id: z.string().nullable(),
  source_dish_id: z.string().nullable(),
  name: z.string(),
  ingredients: z.array(z.object({ name: z.string(), quantity: z.coerce.number(), unit: z.enum(UNITS) })),
  steps: z.array(z.string()),
  servings: z.number(),
  created_at: z.string(),
  /** Por porción; null en recetas sin datos o si falta la migración del recetario. */
  nutrition: NutritionSchema.nullable().catch(null).default(null),
  tips: z.array(z.string()).nullable().catch(null).default(null),
  meal: MealSchema.nullable().catch(null).default(null),
  origin: z.enum(RECIPE_ORIGINS).catch("menu").default("menu"),
});
export type SavedRecipe = z.infer<typeof RecipeSchema>;

const BASE_COLUMNS = "id, household_id, user_id, source_dish_id, name, ingredients, steps, servings, created_at";
const COLUMNS = `${BASE_COLUMNS}, nutrition, tips, meal, origin`;

type Result = { data: unknown; error: { code?: string } | null };

/** Sin la migración del recetario, las columnas nuevas no existen (42703): se lee sin ellas. */
async function select(run: (columns: string) => PromiseLike<Result>): Promise<Result> {
  const first = await run(COLUMNS);
  return first.error?.code === "42703" ? run(BASE_COLUMNS) : first;
}

/** Recetas guardadas del hogar de `userId`, las más recientes primero. */
export async function listSavedRecipes(supabase: SupabaseServerClient, userId: string): Promise<SavedRecipe[]> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await select((columns) =>
    supabase.from("saved_recipes").select(columns).eq(scope.column, scope.value).order("created_at", { ascending: false }),
  );
  if (error) {
    throw new Error("No se pudo leer el recetario.");
  }
  return z.array(RecipeSchema).parse(data);
}

/** Una receta guardada (RLS: del hogar o, en solo lectura, del superadministrador). */
export async function getSavedRecipe(supabase: SupabaseServerClient, id: string): Promise<SavedRecipe | null> {
  const { data } = await select((columns) => supabase.from("saved_recipes").select(columns).eq("id", id).maybeSingle());
  const parsed = RecipeSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** ¿Ya está guardado este platillo en el recetario del hogar? */
export async function isDishSaved(supabase: SupabaseServerClient, userId: string, dishId: string): Promise<boolean> {
  const scope = await dataScope(supabase, userId);
  const { count } = await supabase
    .from("saved_recipes")
    .select("id", { count: "exact", head: true })
    .eq(scope.column, scope.value)
    .eq("source_dish_id", dishId);
  return (count ?? 0) > 0;
}

/** Id de una receta del hogar con ese nombre (para no duplicar las de ejemplo). */
export async function findRecipeByName(supabase: SupabaseServerClient, userId: string, name: string): Promise<string | null> {
  const scope = await dataScope(supabase, userId);
  const { data } = await supabase.from("saved_recipes").select("id").eq(scope.column, scope.value).eq("name", name).limit(1).maybeSingle();
  return typeof data?.id === "string" ? data.id : null;
}
