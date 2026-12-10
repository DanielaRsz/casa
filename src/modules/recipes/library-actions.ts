"use server";

import { revalidatePath } from "next/cache";
import { ThinkingLevel } from "@google/genai";
import { requireUser } from "@/modules/auth/guards";
import { screenRecipeToSave } from "@/modules/menu/lib/safe-recipe";
import { RecipeAiSchema } from "@/modules/menu/schemas";
import { aiPrivacyContext, medicalBlocked } from "@/modules/profile/ai-context";
import { getProfile } from "@/modules/profile/queries";
import { callStructured } from "@/core/ai/call-structured";
import { consumeQuota } from "@/core/ai/quota";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { estimateNutrition } from "./lib/estimate-nutrition";
import { findExploreRecipe, scaleQuantity } from "./lib/explore";
import { insertRecipe } from "./lib/insert-recipe";
import { saveExploreRecipeCore } from "./lib/save-explore-recipe";
import { findRecipeByName } from "./queries";
import { ManualRecipeSchema, SaveExploreRecipeSchema, SuggestedRecipeSchema } from "./schemas";


/** Crea una receta escrita a mano; la nutrición se estima con el catálogo de alimentos. */
export async function createManualRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  const parsed = ManualRecipeSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const data = parsed.data;
  const id = await insertRecipe(supabase, {
    ...data,
    nutrition: estimateNutrition(data.ingredients, data.servings).perServing,
    tips: null,
    origin: "manual",
  });
  if (!id) {
    return fail("ERROR_INESPERADO");
  }
  revalidatePath("/recetas");
  return ok({ id });
}

/** Guarda una receta que sugirió la IA (ya trae pasos y recomendaciones: no gasta otra llamada). */
export async function saveSuggestedRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const parsed = SuggestedRecipeSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const recipe = parsed.data;
  const existing = await findRecipeByName(supabase, user.id, recipe.name);
  if (existing) {
    return ok({ id: existing });
  }
  const profile = await getProfile(supabase, user.id);
  // La receta llega del cliente: se valida otra vez contra las restricciones actuales del hogar.
  const screened = screenRecipeToSave(recipe, medicalBlocked(profile));
  if (!screened.ok) {
    return screened;
  }
  const servings = profile.householdSize ?? 1;
  const id = await insertRecipe(supabase, {
    name: recipe.name,
    ingredients: recipe.ingredients.map((item) => ({ ...item, quantity: scaleQuantity(item.quantity, item.unit, servings) })),
    steps: screened.data.steps,
    servings,
    nutrition: recipe.nutrition,
    tips: screened.data.tips,
    meal: recipe.meal,
    origin: "ia",
  });
  if (!id) {
    return fail("ERROR_INESPERADO");
  }
  revalidatePath("/recetas");
  return ok({ id });
}

/**
 * Guarda en «Mis recetas» un platillo de los menús de ejemplo, con ingredientes para el hogar y su
 * preparación paso a paso (la IA la escribe una sola vez; cuota «receta»).
 */
export async function saveExploreRecipe(input: unknown): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  const parsed = SaveExploreRecipeSchema.safeParse(input);
  const recipe = parsed.success ? findExploreRecipe(parsed.data.slug) : undefined;
  if (!recipe) {
    return fail("NO_ENCONTRADO");
  }
  const existing = await findRecipeByName(supabase, user.id, recipe.name);
  if (existing) {
    return ok({ id: existing });
  }

  const profile = await getProfile(supabase, user.id);
  const servings = profile.householdSize ?? 1;
  const ingredients = recipe.ingredients.map((item) => ({ ...item, quantity: scaleQuantity(item.quantity, item.unit, servings) }));
  // Valida el platillo contra las restricciones del hogar ANTES de la cuota y de Gemini.
  const privacy = aiPrivacyContext(profile);
  const saved = await saveExploreRecipeCore(profile, { name: recipe.name, ingredients, nutrition: recipe.nutrition, meal: recipe.meal }, servings, {
    consumeQuota: () => consumeQuota(supabase, "receta"),
    generate: (prompt) => callStructured({ schema: RecipeAiSchema, thinkingLevel: ThinkingLevel.MINIMAL, prompt, privacy }),
    insert: (row) => insertRecipe(supabase, { ...row, origin: "ejemplo" }),
  });
  if (saved.ok) {
    revalidatePath("/recetas");
  }
  return saved;
}
