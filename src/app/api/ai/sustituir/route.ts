import { ThinkingLevel } from "@google/genai";
import { requireUserForApi } from "@/modules/auth/guards";
import { applyDishChange, loadAdjustContext } from "@/modules/menu/lib/adjust-context";
import { dishCostCents } from "@/modules/menu/lib/evaluate-menu";
import { violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { aiPrivacyContext, privateBlocked } from "@/modules/profile/ai-context";
import { roundNutrition } from "@/modules/menu/lib/nutrition";
import { NutritionEstimateSchema, PriceEstimateSchema, SubstituteInputSchema, type Nutrition } from "@/modules/menu/schemas";
import { priceKey } from "@/modules/shopping/lib/build-shopping-list";
import { readJson, respond } from "@/core/api-response";
import { callStructured } from "@/core/ai/call-structured";
import { estimatePricePrompt, nutritionPrompt } from "@/core/ai/prompts/ajuste";
import { consumeQuota } from "@/core/ai/quota";
import { normalizeName } from "@/core/normalize";
import { fail, fromZodError } from "@/core/result";
import { toBaseUnit } from "@/core/units";

export const maxDuration = 60;

/** Sustituye un ingrediente de un platillo sin rebasar el presupuesto (FR-020). */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const { supabase, user } = auth.data;
  const parsed = SubstituteInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }
  const { dishId, ingredient, replacement, confirm } = parsed.data;

  const loaded = await loadAdjustContext(supabase, user.id, dishId);
  if (!loaded.ok) {
    return respond(loaded);
  }
  const ctx = loaded.data;
  if (ctx.dish.cooked_at && !confirm) {
    return respond(
      fail("VALIDACION", {
        message: "Este platillo ya está cocinado. Si lo cambias, no se devolverá nada a tu alacena.",
        fieldErrors: { confirm: ["Confirma el cambio."] },
      }),
    );
  }
  if (!ctx.dish.ingredients.some((item) => item.normalized_name === ingredient)) {
    return respond(fail("VALIDACION", { fieldErrors: { ingredient: ["Ese ingrediente no está en el platillo."] } }));
  }

  const normalized = normalizeName(replacement.name);
  const blocked = privateBlocked(ctx.profile);
  const privacy = aiPrivacyContext(ctx.profile);
  if (violatesRestrictions(normalized, blocked)) {
    return respond(fail("IA_RESTRICCION", { message: "Ese ingrediente está en tus restricciones." }));
  }

  // Precio: el recordado; si no hay, una estimación de la IA (consume cuota de ajuste).
  const baseUnit = toBaseUnit(1, replacement.unit).unit;
  const key = priceKey(normalized, baseUnit);
  const estimates = new Map<string, number>();
  let quotaUsed = false;
  if (!ctx.prices.has(key)) {
    quotaUsed = true;
    const quota = await consumeQuota(supabase, "ajuste");
    if (!quota.ok) {
      return respond(quota);
    }
    const estimate = await callStructured({
      schema: PriceEstimateSchema,
      prompt: estimatePricePrompt(replacement.name, baseUnit),
      privacy,
      thinkingLevel: ThinkingLevel.MINIMAL,
    });
    if (!estimate.ok) {
      return respond(estimate);
    }
    estimates.set(key, estimate.data.unit_price_cents);
  }

  const fromPantry = ctx.pantry.some(
    (item) => item.normalized_name === normalized && (item.expires_on === null || item.expires_on >= ctx.today),
  );
  const ingredients = ctx.dish.ingredients.map((item) =>
    item.normalized_name === ingredient
      ? { name: replacement.name, normalized_name: normalized, quantity: replacement.quantity, unit: replacement.unit, from_pantry: fromPantry }
      : item,
  );
  const costed = ingredients.map((item) => ({ ...item, est_unit_price_cents: null }));

  // Nutrición nueva: si la IA no responde o no hay cuota, queda sin datos en vez de mostrar la anterior.
  let nutrition: Nutrition | null = null;
  const quota = quotaUsed ? { ok: true } : await consumeQuota(supabase, "ajuste");
  if (quota.ok) {
    const estimated = await callStructured({
      schema: NutritionEstimateSchema,
      privacy,
      prompt: nutritionPrompt(ctx.dish.name, ctx.menu.household_size, ingredients.map((item) => `${item.quantity} ${item.unit} de ${item.name}`)),
      thinkingLevel: ThinkingLevel.MINIMAL,
    });
    nutrition = estimated.ok ? roundNutrition(estimated.data.nutrition) : null;
  }

  const applied = await applyDishChange(
    ctx,
    { ingredients, estimatedCostCents: dishCostCents({ ingredients: costed }, ctx.prices, estimates), nutrition },
    estimates,
  );
  return respond(applied);
}
