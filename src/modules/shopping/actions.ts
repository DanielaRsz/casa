"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/modules/auth/guards";
import { isOwnHousehold } from "@/modules/household/scope";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { toBaseUnit, UNITS } from "@/core/units";
import { budgetStatus } from "./lib/budget-status";
import { CorrectPriceSchema, MarkInputSchema } from "./schemas";

/** Marca un producto como comprado y lo agrega a la alacena (FR-021). */
export async function markPurchased(input: unknown): Promise<ActionResult<null>> {
  const { supabase } = await requireUser();
  const parsed = MarkInputSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { error } = await supabase.rpc("mark_shopping_item_purchased", { p_item_id: parsed.data.itemId });
  if (error) {
    return error.message.includes("PRODUCTO_NO_ENCONTRADO") ? fail("NO_ENCONTRADO") : fail("ERROR_INESPERADO");
  }
  revalidatePath("/compras");
  revalidatePath("/alacena");
  return ok(null);
}

const ItemSchema = z.object({
  id: z.string(),
  household_id: z.string(),
  menu_id: z.string(),
  normalized_name: z.string(),
  quantity: z.coerce.number(),
  unit: z.enum(UNITS),
  menus: z.object({ budget_cents: z.number(), status: z.string() }),
});

/**
 * Corrige el costo de una línea y recuerda el precio unitario como `manual` (FR-018). Guarda el
 * precio aunque se exceda el presupuesto y devuelve el excedente para avisar (R10).
 */
export async function correctPrice(input: unknown): Promise<ActionResult<{ totalCents: number; overBudgetCents: number }>> {
  const { supabase, user } = await requireUser();
  const parsed = CorrectPriceSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { itemId, lineTotal } = parsed.data;

  const { data } = await supabase
    .from("shopping_items")
    .select("id, household_id, menu_id, normalized_name, quantity, unit, menus(budget_cents, status)")
    .eq("id", itemId)
    .maybeSingle();
  const item = ItemSchema.safeParse(data);
  if (!item.success) {
    return fail("NO_ENCONTRADO");
  }
  if (!(await isOwnHousehold(supabase, user.id, item.data.household_id)) || item.data.menus.status !== "activo") {
    return fail("PROHIBIDO");
  }

  const { error } = await supabase
    .from("shopping_items")
    .update({ price_cents: lineTotal, price_source: "manual" })
    .eq("id", itemId)
    .eq("household_id", item.data.household_id);
  if (error) {
    return fail("ERROR_INESPERADO");
  }

  const base = toBaseUnit(item.data.quantity, item.data.unit);
  const unitPrice = Math.max(1, Math.round(lineTotal / base.quantity));
  await supabase.from("ingredient_prices").upsert(
    { normalized_name: item.data.normalized_name, base_unit: base.unit, price_cents: unitPrice, source: "manual" },
    { onConflict: "household_id,normalized_name,base_unit" },
  );

  const { data: lines } = await supabase.from("shopping_items").select("price_cents").eq("menu_id", item.data.menu_id);
  const totalCents = (lines ?? []).reduce((sum, line) => sum + (typeof line.price_cents === "number" ? line.price_cents : 0), 0);
  revalidatePath("/compras");
  revalidatePath("/");
  return ok({ totalCents, overBudgetCents: budgetStatus(totalCents, item.data.menus.budget_cents).overBudgetCents });
}
