import { requireUserForApi } from "@/modules/auth/guards";
import { ensureRecipeSteps } from "@/modules/menu/lib/ensure-recipe-steps";
import { recipeDeps } from "@/modules/menu/lib/recipe-deps";
import { getHouseholdId } from "@/modules/household/scope";
import { DishIdSchema } from "@/modules/menu/schemas";
import { readJson, respond } from "@/core/api-response";
import { fromZodError, ok } from "@/core/result";

export const maxDuration = 60;

/** Genera (una sola vez) los pasos de la receta de un platillo del hogar (FR-017, FR-030). */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const { supabase, user } = auth.data;

  const parsed = DishIdSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }

  // ensureRecipeSteps verifica la propiedad ANTES de consumir cuota o llamar a Gemini.
  const result = await ensureRecipeSteps(await getHouseholdId(supabase, user.id), parsed.data.dishId, recipeDeps(supabase, user.id));
  return respond(result.ok ? ok({ steps: result.data.steps, tips: result.data.tips }) : result);
}
