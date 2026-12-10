import "server-only";
import { z } from "zod";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { UNITS } from "@/core/units";
import { budgetStatus, type BudgetStatus } from "./lib/budget-status";

const ShoppingRowSchema = z.object({
  id: z.string(),
  menu_id: z.string(),
  household_id: z.string(),
  user_id: z.string().nullable(),
  name: z.string(),
  normalized_name: z.string(),
  quantity: z.coerce.number(),
  unit: z.enum(UNITS),
  price_cents: z.number(),
  price_source: z.enum(["estimado", "ticket", "manual"]),
  purchased_at: z.string().nullable(),
});
export type ShoppingRow = z.infer<typeof ShoppingRowSchema>;

export type ShoppingListView = {
  items: ShoppingRow[];
  totalCents: number;
  budgetCents: number;
} & BudgetStatus;

/** Líneas de la lista del menú (pendientes primero), su total y el estado del presupuesto. */
export async function getShoppingList(
  supabase: SupabaseServerClient,
  menu: { id: string; budget_cents: number },
): Promise<ShoppingListView> {
  const { data, error } = await supabase
    .from("shopping_items")
    .select("id, menu_id, household_id, user_id, name, normalized_name, quantity, unit, price_cents, price_source, purchased_at")
    .eq("menu_id", menu.id);
  if (error) {
    throw new Error("No se pudo leer la lista de compras.");
  }
  const items = z
    .array(ShoppingRowSchema)
    .parse(data)
    .sort(
      (a, b) =>
        Number(a.purchased_at !== null) - Number(b.purchased_at !== null) || a.name.localeCompare(b.name, "es-MX"),
    );
  const totalCents = items.reduce((sum, item) => sum + item.price_cents, 0);
  return { items, totalCents, budgetCents: menu.budget_cents, ...budgetStatus(totalCents, menu.budget_cents) };
}
