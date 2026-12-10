import "server-only";
import { z } from "zod";
import { requireSuperadmin } from "@/modules/auth/guards";
import { getActiveMenu, listMenuHistory } from "@/modules/menu/queries";
import { getPantry } from "@/modules/pantry/queries";
import { listSavedRecipes } from "@/modules/recipes/queries";
import { getShoppingList } from "@/modules/shopping/queries";

const AccountRowSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: z.enum(["user", "superadmin"]),
  active: z.boolean(),
  must_change_password: z.boolean(),
  created_at: z.string(),
});
export type AccountRow = z.infer<typeof AccountRowSchema>;

const PriceRowSchema = z.object({
  normalized_name: z.string(),
  base_unit: z.string(),
  price_cents: z.number(),
  source: z.enum(["estimado", "ticket", "manual"]),
  updated_at: z.string(),
});
export type PriceRow = z.infer<typeof PriceRowSchema>;

const ACCOUNT_COLUMNS = "id, email, role, active, must_change_password, created_at";

/**
 * Lista las cuentas con el cliente del USUARIO: la política RLS «superadmin lee» basta, así que
 * nunca se usa el service role para leer (contracts/app-interfaces.md).
 */
export async function listAccounts(): Promise<AccountRow[]> {
  const { supabase } = await requireSuperadmin();
  const { data, error } = await supabase.from("accounts").select(ACCOUNT_COLUMNS).order("created_at", { ascending: true });
  if (error) {
    throw new Error("No se pudieron leer las cuentas.");
  }
  return z.array(AccountRowSchema).parse(data);
}

/**
 * Todo lo de `userId` para el panel en SOLO LECTURA (FR-026). Lee con el cliente del
 * superadministrador: RLS «superadmin lee», nunca el service role.
 *
 * LIFE OS, Fase 4: los datos domésticos son del hogar, pero el superadministrador no puede leer
 * las membresías ajenas; por eso se muestran las filas que la cuenta creó (`user_id` = autor).
 * El perfil del hogar y los datos personales no se leen.
 */
export async function getUserSnapshot(userId: string) {
  const { supabase } = await requireSuperadmin();
  const { data } = await supabase.from("accounts").select(ACCOUNT_COLUMNS).eq("id", userId).maybeSingle();
  const account = AccountRowSchema.safeParse(data);
  if (!account.success) {
    return null;
  }
  const [pantry, prices, active, history, recipes] = await Promise.all([
    getPantry(supabase, userId),
    supabase
      .from("ingredient_prices")
      .select("normalized_name, base_unit, price_cents, source, updated_at")
      .eq("user_id", userId)
      .order("normalized_name"),
    getActiveMenu(supabase, userId),
    listMenuHistory(supabase, userId),
    listSavedRecipes(supabase, userId),
  ]);
  const shopping = active ? await getShoppingList(supabase, active.menu) : null;
  return {
    account: account.data,
    pantry,
    prices: z.array(PriceRowSchema).parse(prices.data ?? []),
    active,
    shopping,
    history,
    recipes,
  };
}
export type UserSnapshot = NonNullable<Awaited<ReturnType<typeof getUserSnapshot>>>;
