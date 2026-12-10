import { callStructured, MIN_RETRY_WINDOW_MS } from "@/core/ai/call-structured";
import { buildRepairPrompt, menuPrompt } from "@/core/ai/prompts/menu";
import { addDays } from "@/core/dates";
import { formatMXN } from "@/core/money";
import { fail, ok, type ActionResult } from "@/core/result";
import type { ShoppingLine } from "@/modules/shopping/lib/build-shopping-list";
import { GeneratedMenuSchema, slotOf, type GeneratedMenu, type Nutrition } from "../schemas";
import { dishCostCents, evaluateMenu, isBetterOrEqual, type EvaluatedMenu, type MenuContext } from "./evaluate-menu";
import { roundNutrition } from "./nutrition";
import { aiPrivacyContext, aiSafeTastes, medicalBlocked, privateBlocked } from "@/modules/profile/ai-context";
import { violatesRestrictions } from "./restrictions";
import { isTextSafe } from "./text-safety";
import { POR_CADUCAR_DIAS, usablePantry } from "./validate-menu";

/** Plazo total de la generación (SC-007: respuesta en menos de 90 s). */
export const MENU_DEADLINE_MS = 80_000;
export const MAX_REPAIRS = 2;

export type CreateMenuPayload = {
  start_date: string;
  budget_cents: number;
  household_size: number;
  dishes: {
    day_index: number;
    meal: string;
    name: string;
    ingredients: { name: string; normalized_name: string; quantity: number; unit: string; from_pantry: boolean }[];
    estimated_cost_cents: number;
    is_leftover: boolean;
    leftover_from: { day_index: number; meal: string } | null;
    nutrition: Nutrition | null;
  }[];
  shopping: Omit<ShoppingLine, "unit_price_cents">[];
};

export type GeneratedMenuResult = {
  payload: CreateMenuPayload;
  unusedPantry: string[];
  /** Estimaciones de la IA para productos sin precio recordado (se guardan como `estimado`). */
  newEstimates: { normalized_name: string; base_unit: string; price_cents: number }[];
};

export type GenerateMenuArgs = {
  context: MenuContext;
  startDate: string;
  today: string;
  call?: typeof callStructured<GeneratedMenu>;
  now?: () => number;
};

/**
 * Genera el menú de 45 platillos con un plazo total de 80 s: hasta 2 reparaciones, solo si quedan
 * al menos 20 s; al vencer el plazo aborta la llamada en curso. Resultado por precedencia
 * RN3 > RN2 > RN1: RN3 → IA_RESTRICCION; RN2 → PRESUPUESTO_INSUFICIENTE; RN1 o caducidad → se
 * acepta con `unusedPantry`.
 */
export async function generateMenu(args: GenerateMenuArgs): Promise<ActionResult<GeneratedMenuResult>> {
  const { context, startDate, today, call = callStructured<GeneratedMenu>, now = Date.now } = args;
  const deadline = now() + MENU_DEADLINE_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MENU_DEADLINE_MS);
  const hasTime = () => !controller.signal.aborted && deadline - now() >= MIN_RETRY_WINDOW_MS;

  // Privacidad (Fase 0): el prompt solo lleva datos de una lista blanca. Las restricciones,
  // alergias, padecimientos e integrantes se quedan aquí y se usan para validar (RN3).
  const blocked = privateBlocked(context.profile);
  const medical = medicalBlocked(context.profile);
  const privacy = aiPrivacyContext(context.profile);
  const tastes = aiSafeTastes(context.profile);
  // Solo se puede nombrar en la retroalimentación lo que no delata una restricción privada.
  const canNameIngredient = (text: string) => isTextSafe(text, medical);
  const soon = addDays(today, POR_CADUCAR_DIAS);
  const prompt = menuPrompt({
    startDate,
    today,
    householdSize: context.profile.householdSize,
    budgetCents: context.profile.budgetCents,
    favoriteDishes: tastes.favorites,
    dislikedIngredients: tastes.dislikes,
    pantry: usablePantry(context.pantry, blocked, today)
      .sort((a, b) => (a.expires_on ?? "9999").localeCompare(b.expires_on ?? "9999"))
      .map((item) => ({ ...item, soon: item.expires_on !== null && item.expires_on <= soon })),
    prices: [...context.prices]
      .map(([key, price]) => {
        const [normalized_name = "", base_unit = ""] = key.split("|");
        return { normalized_name, base_unit, price_cents: price.price_cents };
      })
      // Un precio de algo bloqueado no sirve y, junto con su ausencia en el menú, delataría la restricción.
      .filter((price) => !violatesRestrictions(price.normalized_name, blocked)),
  });

  try {
    const first = await call({ schema: GeneratedMenuSchema, prompt, privacy, signal: controller.signal, deadline });
    if (!first.ok) {
      return controller.signal.aborted ? fail("IA_NO_DISPONIBLE") : fail(first.error.code);
    }
    let best = evaluateMenu(first.data, context, startDate, today);

    for (let repair = 0; repair < MAX_REPAIRS && best.violations.length > 0 && hasTime(); repair += 1) {
      const next = await call({
        schema: GeneratedMenuSchema,
        prompt: `${prompt}\n\n${buildRepairPrompt(best.violations, { canNameIngredient, describeSlot: slotDescriber(best.dishes) })}`,
        privacy,
        signal: controller.signal,
        deadline,
      });
      if (!next.ok) {
        break;
      }
      const evaluated = evaluateMenu(next.data, context, startDate, today);
      if (isBetterOrEqual(evaluated.violations, best.violations)) {
        best = evaluated;
      }
    }
    return finalize(best, context, startDate);
  } finally {
    clearTimeout(timer);
  }
}

/** «El platillo del día 3 (comida)»: forma de nombrar un platillo sin repetir su nombre. */
function slotDescriber(dishes: readonly GeneratedMenu["dishes"][number][]) {
  const bySlot = new Map(dishes.map((dish) => [dish.name, `El platillo del día ${dish.day_index + 1} (${dish.meal})`]));
  return (name: string) => bySlot.get(name);
}

function finalize(best: EvaluatedMenu, context: MenuContext, startDate: string): ActionResult<GeneratedMenuResult> {
  if (best.violations.some((v) => v.rule === "RN3")) {
    return fail("IA_RESTRICCION");
  }
  const overBudget = best.violations.find((v) => v.rule === "RN2");
  if (overBudget?.rule === "RN2") {
    return fail("PRESUPUESTO_INSUFICIENTE", {
      faltanteCents: overBudget.overBudgetCents,
      message: `Tu presupuesto no alcanza para 15 días; faltan aprox. ${formatMXN(overBudget.overBudgetCents)}.`,
    });
  }

  const unusedPantry = [
    ...new Set(best.violations.flatMap((v) => (v.rule === "RN1" || v.rule === "caducidad" ? [v.item] : []))),
  ];
  const newEstimates = [...best.aiEstimates]
    .filter(([key]) => !context.prices.has(key))
    .map(([key, price_cents]) => {
      const [normalized_name = "", base_unit = ""] = key.split("|");
      return { normalized_name, base_unit, price_cents };
    });

  return ok({ unusedPantry, newEstimates, payload: toCreateMenuPayload(best, context, startDate) });
}

/** Carga de `create_menu`: costos por platillo, nutrición (los sobrantes heredan la del original) y compras. */
export function toCreateMenuPayload(best: Omit<EvaluatedMenu, "violations">, context: MenuContext, startDate: string): CreateMenuPayload {
  const bySlot = new Map(best.dishes.map((dish) => [slotOf(dish.day_index, dish.meal), dish]));
  return {
    start_date: startDate,
    budget_cents: context.profile.budgetCents,
    household_size: context.profile.householdSize,
    dishes: best.dishes.map((dish) => ({
      day_index: dish.day_index,
      meal: dish.meal,
      name: dish.name,
      ingredients: dish.ingredients.map(({ name, normalized_name, quantity, unit, from_pantry }) => ({
        name, normalized_name, quantity, unit, from_pantry,
      })),
      estimated_cost_cents: dishCostCents(dish, context.prices, best.aiEstimates),
      is_leftover: dish.is_leftover,
      leftover_from: dish.leftover_from,
      nutrition: roundNutrition(
        (dish.leftover_from ? bySlot.get(slotOf(dish.leftover_from.day_index, dish.leftover_from.meal))?.nutrition : undefined) ??
          dish.nutrition,
      ),
    })),
    shopping: best.shopping.items.map(({ unit_price_cents: _unit, ...line }) => line),
  };
}

