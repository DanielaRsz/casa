"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/modules/auth/guards";
import { recipeDeps } from "@/modules/menu/lib/recipe-deps";
import { dataScope, getHouseholdId } from "@/modules/household/scope";
import { UnitSchema } from "@/modules/menu/schemas";
import { fail, fromZodError, type ActionResult } from "@/core/result";
import { saveRecipeCore } from "./lib/save-recipe";
import { DeleteRecipeSchema, SaveRecipeSchema } from "./schemas";

const IngredientsSchema = z.array(
  z.object({ name: z.string(), normalized_name: z.string(), quantity: z.coerce.number(), unit: UnitSchema }),
);

/** Guarda el platillo en «Recetas Guardadas» (FR-024, FR-030). */
export async function saveRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const parsed = SaveRecipeSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const householdId = await getHouseholdId(supabase, user.id);
  const result = await saveRecipeCore(householdId, parsed.data.dishId, {
    ...recipeDeps(supabase, user.id),
    async loadIngredients(dishId) {
      const { data } = await supabase.from("menu_dishes").select("ingredients").eq("id", dishId).eq("household_id", householdId ?? "").maybeSingle();
      return IngredientsSchema.catch([]).parse(data?.ingredients);
    },
    async findSaved(dishId) {
      const { data } = await supabase.from("saved_recipes").select("id").eq("household_id", householdId ?? "").eq("source_dish_id", dishId).maybeSingle();
      return typeof data?.id === "string" ? data.id : null;
    },
    async insertSaved(recipe) {
      const { data, error } = await supabase.from("saved_recipes").insert(recipe).select("id").single();
      return error || typeof data?.id !== "string" ? null : data.id;
    },
  });

  if (result.ok) {
    revalidatePath("/recetas");
    revalidatePath(`/menu/${parsed.data.dishId}`);
  }
  return result;
}

/** Elimina una receta guardada y vuelve al recetario. */
export async function deleteRecipe(input: unknown): Promise<ActionResult<null>> {
  const { supabase, user } = await requireUser();
  const parsed = DeleteRecipeSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const scope = await dataScope(supabase, user.id);
  const { error, count } = await supabase
    .from("saved_recipes")
    .delete({ count: "exact" })
    .eq("id", parsed.data.id)
    .eq(scope.column, scope.value);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  if (count === 0) {
    return fail("NO_ENCONTRADO");
  }
  revalidatePath("/recetas");
  redirect("/recetas");
}
