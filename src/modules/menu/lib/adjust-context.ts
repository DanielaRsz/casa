import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mexicoCityToday } from "@/core/dates";
import { fail, ok, type ActionResult } from "@/core/result";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { recalcPending, wouldExceedBudget } from "@/modules/shopping/lib/recalc-pending";
import { formatMXN } from "@/core/money";
import { getProfile } from "@/modules/profile/queries";
import type { Profile } from "@/modules/profile/schemas";
import type { Nutrition } from "../schemas";
import { getDish, type MenuDish, type MenuRow, type StoredIngredient } from "../queries";
import { loadPantryStock, loadPrices } from "./menu-context";

export type AdjustContext = {
  supabase: SupabaseServerClient;
  userId: string;
  dish: MenuDish;
  menu: MenuRow;
  dishes: MenuDish[];
  profile: Profile;
  pantry: Awaited<ReturnType<typeof loadPantryStock>>;
  prices: Awaited<ReturnType<typeof loadPrices>>;
  purchased: { price_cents: number }[];
  today: string;
};

/** Carga todo lo necesario para ajustar un platillo propio de un menú ACTIVO. */
export async function loadAdjustContext(
  supabase: SupabaseServerClient,
  userId: string,
  dishId: string,
): Promise<ActionResult<AdjustContext>> {
  const found = await getDish(supabase, userId, dishId);
  if (!found) {
    return fail("NO_ENCONTRADO");
  }
  if (!found.isOwner) {
    return fail("PROHIBIDO");
  }
  if (found.menu.status !== "activo") {
    return fail("PROHIBIDO", { message: "Este menú ya no está activo; solo puedes consultarlo." });
  }
  const [profile, pantry, prices, { data: purchased, error }] = await Promise.all([
    getProfile(supabase, userId),
    loadPantryStock(supabase, userId),
    loadPrices(supabase, userId),
    supabase.from("shopping_items").select("price_cents").eq("menu_id", found.menu.id).not("purchased_at", "is", null),
  ]);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  return ok({
    supabase,
    userId,
    dish: found.dish,
    menu: found.menu,
    dishes: found.dishes,
    profile,
    pantry,
    prices,
    purchased: z.array(z.object({ price_cents: z.number() })).parse(purchased ?? []),
    today: mexicoCityToday(),
  });
}

/**
 * Aplica nuevos ingredientes (y nombre) a un platillo: recalcula la lista pendiente, verifica el
 * presupuesto (RN2) y guarda. Si se excede, NO aplica nada y devuelve `EXCEDE_PRESUPUESTO`.
 */
export async function applyDishChange(
  ctx: AdjustContext,
  change: { name?: string; ingredients: StoredIngredient[]; estimatedCostCents: number; nutrition: Nutrition | null },
  aiEstimates?: Map<string, number>,
): Promise<ActionResult<{ dish: MenuDish; totalCents: number }>> {
  const dishes = ctx.dishes.map((dish) =>
    dish.id === ctx.dish.id ? { ...dish, ingredients: change.ingredients } : dish,
  );
  const recalc = recalcPending({
    dishes: dishes.map((dish) => ({ ingredients: dish.ingredients, cooked: dish.cooked_at !== null })),
    pantry: ctx.pantry,
    prices: ctx.prices,
    purchased: ctx.purchased,
    today: ctx.today,
    ...(aiEstimates ? { aiEstimates } : {}),
  });
  const excess = wouldExceedBudget(recalc.totalCents, ctx.menu.budget_cents);
  if (excess !== null) {
    return fail("EXCEDE_PRESUPUESTO", {
      overBudgetCents: excess,
      message: `Este cambio rebasaría tu presupuesto por ${formatMXN(excess)}.`,
    });
  }

  const update = {
    ...(change.name ? { name: change.name, is_leftover: false, leftover_from_id: null } : {}),
    ingredients: change.ingredients,
    estimated_cost_cents: change.estimatedCostCents,
    recipe_steps: null,
    nutrition: change.nutrition,
  };
  const { error } = await ctx.supabase.from("menu_dishes").update(update).eq("id", ctx.dish.id).eq("household_id", ctx.dish.household_id);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  const { error: rpcError } = await ctx.supabase.rpc("replace_pending_shopping", {
    p_menu_id: ctx.menu.id,
    p_items: recalc.pending.map(({ unit_price_cents: _unit, ...line }) => line),
  });
  if (rpcError) {
    return fail("ERROR_INESPERADO");
  }

  // Estimaciones nuevas de la IA: se recuerdan sin sobrescribir precios de ticket ni manuales.
  const newEstimates = [...(aiEstimates ?? [])].filter(([key]) => !ctx.prices.has(key));
  if (newEstimates.length > 0) {
    await ctx.supabase.from("ingredient_prices").upsert(
      newEstimates.map(([key, price_cents]) => {
        const [normalized_name, base_unit] = key.split("|");
        return { normalized_name, base_unit, price_cents, source: "estimado" };
      }),
      { onConflict: "household_id,normalized_name,base_unit", ignoreDuplicates: true },
    );
  }

  revalidatePath("/");
  revalidatePath("/compras");
  revalidatePath(`/menu/${ctx.dish.id}`);
  return ok({ dish: { ...ctx.dish, ...update, name: change.name ?? ctx.dish.name }, totalCents: recalc.totalCents });
}
