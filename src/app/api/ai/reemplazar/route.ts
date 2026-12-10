import { ThinkingLevel } from "@google/genai";
import { requireUserForApi } from "@/modules/auth/guards";
import { applyDishChange, loadAdjustContext } from "@/modules/menu/lib/adjust-context";
import { collectEstimates, dishCostCents, sanitizeDishes } from "@/modules/menu/lib/evaluate-menu";
import { roundNutrition } from "@/modules/menu/lib/nutrition";
import { violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { isTextSafe } from "@/modules/menu/lib/text-safety";
import { usablePantry } from "@/modules/menu/lib/validate-menu";
import { MEAL_LABEL, ReplaceDishInputSchema, ReplacementDishSchema } from "@/modules/menu/schemas";
import { aiPrivacyContext, aiSafeTastes, medicalBlocked, privateBlocked } from "@/modules/profile/ai-context";
import { recalcPending } from "@/modules/shopping/lib/recalc-pending";
import { readJson, respond } from "@/core/api-response";
import { callStructured } from "@/core/ai/call-structured";
import { replaceDishPrompt } from "@/core/ai/prompts/ajuste";
import { consumeQuota } from "@/core/ai/quota";
import { formatMXN } from "@/core/money";
import { fail, fromZodError, type ActionError } from "@/core/result";

export const maxDuration = 60;

/**
 * Intentos de la IA por reemplazo (antes 2). Al no conocer las restricciones privadas, la IA puede
 * proponer algo que el servidor rechaza; un intento más compensa sin rebasar `maxDuration`.
 */
const REPLACE_ATTEMPTS = 3;

/** Reemplaza un platillo por otro que respete restricciones y presupuesto (FR-020). */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const { supabase, user } = auth.data;
  const parsed = ReplaceDishInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }

  const loaded = await loadAdjustContext(supabase, user.id, parsed.data.dishId);
  if (!loaded.ok) {
    return respond(loaded);
  }
  const ctx = loaded.data;
  if (ctx.dish.cooked_at && !parsed.data.confirm) {
    return respond(
      fail("VALIDACION", {
        message: "Este platillo ya está cocinado. Si lo reemplazas, no se devolverá nada a tu alacena.",
        fieldErrors: { confirm: ["Confirma el reemplazo."] },
      }),
    );
  }

  const quota = await consumeQuota(supabase, "ajuste");
  if (!quota.ok) {
    return respond(quota);
  }

  // Privacidad (Fase 0): restricciones, alergias y padecimientos se quedan en el servidor y solo
  // validan la propuesta; a la IA solo van los gustos que pueden compartirse.
  const blocked = privateBlocked(ctx.profile);
  const medical = medicalBlocked(ctx.profile);
  // Solo se mencionan nombres de platillos que no delatan una restricción privada.
  const nameable = (name: string) => isTextSafe(name, medical);
  const privacy = aiPrivacyContext(ctx.profile);
  const dislikes = aiSafeTastes(ctx.profile).dislikes;
  const withoutDish = recalcPending({
    dishes: ctx.dishes.map((dish) => ({
      ingredients: dish.id === ctx.dish.id ? [] : dish.ingredients,
      cooked: dish.cooked_at !== null,
    })),
    pantry: ctx.pantry,
    prices: ctx.prices,
    purchased: ctx.purchased,
    today: ctx.today,
  });

  let feedback: string | undefined;
  const rejected: string[] = [];
  let lastError: ActionError = { code: "IA_RESTRICCION", message: "No logramos un platillo que respete tus restricciones. Intenta de nuevo." };
  for (let attempt = 0; attempt < REPLACE_ATTEMPTS; attempt += 1) {
    const generated = await callStructured({
      schema: ReplacementDishSchema,
      thinkingLevel: ThinkingLevel.LOW,
      privacy,
      prompt: replaceDishPrompt({
        currentName: nameable(ctx.dish.name) ? ctx.dish.name : null,
        meal: MEAL_LABEL[ctx.dish.meal].toLowerCase(),
        householdSize: ctx.menu.household_size,
        otherDishes: ctx.dishes.filter((dish) => dish.id !== ctx.dish.id).map((dish) => dish.name).filter(nameable),
        pantry: usablePantry(ctx.pantry, blocked, ctx.today).map((item) => item.normalized_name),
        dislikes,
        availableCents: ctx.menu.budget_cents - withoutDish.totalCents,
        ...(feedback ? { feedback } : {}),
      }),
    });
    if (!generated.ok) {
      return respond(generated);
    }

    const [dish] = sanitizeDishes([{ ...generated.data, day_index: 0, meal: ctx.dish.meal, is_leftover: false, leftover_from: null }]);
    const ingredients = dish?.ingredients ?? [];
    const forbidden =
      !isTextSafe(generated.data.name, blocked) ||
      ingredients.some((item) => violatesRestrictions(item.normalized_name, blocked) || violatesRestrictions(item.name, blocked));
    if (forbidden) {
      // Genérico a propósito: no se dice qué ingrediente falló ni por qué (podría revelar una
      // alergia o un padecimiento).
      if (nameable(generated.data.name)) {
        rejected.push(generated.data.name.trim());
      }
      feedback =
        "tu propuesta no se puede usar en este hogar. Propón un platillo completamente distinto, con otros ingredientes principales" +
        (rejected.length > 0 ? `, y que no sea: ${rejected.join(", ")}.` : ".");
      continue;
    }

    const estimates = collectEstimates(dish ? [dish] : []);
    const applied = await applyDishChange(
      ctx,
      {
        name: generated.data.name.trim(),
        ingredients: ingredients.map(({ name, normalized_name, quantity, unit, from_pantry }) => ({ name, normalized_name, quantity, unit, from_pantry })),
        estimatedCostCents: dishCostCents({ ingredients }, ctx.prices, estimates),
        nutrition: roundNutrition(generated.data.nutrition),
      },
      estimates,
    );
    if (applied.ok || applied.error.code !== "EXCEDE_PRESUPUESTO") {
      return respond(applied);
    }
    lastError = applied.error;
    feedback = `tu propuesta rebasa el presupuesto por ${formatMXN(applied.error.overBudgetCents ?? 0)}; usa ingredientes más baratos.`;
  }
  return respond(fail(lastError.code, lastError));
}
