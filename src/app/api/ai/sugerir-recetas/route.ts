import { ThinkingLevel } from "@google/genai";
import { requireUserForApi } from "@/modules/auth/guards";
import { DEFAULT_SHARE, MEAL_SHARE, REFERENCE_TARGETS } from "@/modules/household/members";
import { loadPantryStock } from "@/modules/menu/lib/menu-context";
import { isTextSafe } from "@/modules/menu/lib/text-safety";
import { usablePantry } from "@/modules/menu/lib/validate-menu";
import { aiPrivacyContext, aiSafeTastes, medicalBlocked, privateBlocked } from "@/modules/profile/ai-context";
import { getProfile } from "@/modules/profile/queries";
import { screenSuggestions } from "@/modules/recipes/lib/screen-suggestions";
import { listSavedRecipes } from "@/modules/recipes/queries";
import { RecipeSuggestionsSchema, SuggestRecipesInputSchema } from "@/modules/recipes/schemas";
import { readJson, respond } from "@/core/api-response";
import { callStructured } from "@/core/ai/call-structured";
import { suggestRecipesPrompt } from "@/core/ai/prompts/sugerencias";
import { consumeQuota } from "@/core/ai/quota";
import { mexicoCityToday } from "@/core/dates";
import { fail, fromZodError, ok } from "@/core/result";

export const maxDuration = 60;

/** Propone 3 recetas nuevas balanceadas para el hogar (cuota «receta»). No guarda nada. */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const { supabase, user } = auth.data;
  const parsed = SuggestRecipesInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }
  const { meal } = parsed.data;

  const [profile, pantry, saved] = await Promise.all([
    getProfile(supabase, user.id),
    loadPantryStock(supabase, user.id),
    listSavedRecipes(supabase, user.id),
  ]);
  const quota = await consumeQuota(supabase, "receta");
  if (!quota.ok) {
    return respond(quota);
  }

  // Privacidad (Fase 0): ni integrantes, ni metas personales, ni salud, ni restricciones van a la
  // IA. El balance usa la meta de un adulto de referencia; las porciones por persona se calculan
  // en la app con los datos privados.
  const blocked = privateBlocked(profile);
  const share = meal ? MEAL_SHARE[meal] : DEFAULT_SHARE;
  const result = await callStructured({
    schema: RecipeSuggestionsSchema,
    thinkingLevel: ThinkingLevel.LOW,
    privacy: aiPrivacyContext(profile),
    prompt: suggestRecipesPrompt({
      meal,
      perServing: {
        kcal: Math.round(REFERENCE_TARGETS.kcal * share),
        protein_g: Math.round(REFERENCE_TARGETS.protein_g * share),
        fiber_g: Math.round(REFERENCE_TARGETS.fiber_g * share),
      },
      dislikes: aiSafeTastes(profile).dislikes,
      pantry: usablePantry(pantry, blocked, mexicoCityToday()).map((item) => item.name),
      avoidNames: saved.map((recipe) => recipe.name).filter((name) => isTextSafe(name, medicalBlocked(profile))),
    }),
  });
  if (!result.ok) {
    return respond(result);
  }
  const recipes = screenSuggestions(result.data.recipes, blocked);
  return respond(recipes.length > 0 ? ok({ recipes }) : fail("IA_RESTRICCION", { message: "No logramos recetas que respeten tus restricciones. Intenta de nuevo." }));
}
