import "server-only";
import { z } from "zod";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { dataScope, isOwnHousehold } from "@/modules/household/scope";
import { MEALS, MealSchema, NutritionSchema, UnitSchema, type Meal } from "./schemas";

const MenuRowSchema = z.object({
  id: z.string(),
  household_id: z.string(),
  /** Quien lo creó; null si su cuenta se eliminó (los datos son del hogar). */
  user_id: z.string().nullable(),
  start_date: z.string(),
  status: z.enum(["activo", "historico"]),
  budget_cents: z.number(),
  household_size: z.number(),
  created_at: z.string(),
});
export type MenuRow = z.infer<typeof MenuRowSchema>;

const StoredIngredientSchema = z.object({
  name: z.string(),
  normalized_name: z.string(),
  quantity: z.coerce.number(),
  unit: UnitSchema,
  from_pantry: z.boolean().default(false),
});
export type StoredIngredient = z.infer<typeof StoredIngredientSchema>;

const DishRowSchema = z.object({
  id: z.string(),
  menu_id: z.string(),
  household_id: z.string(),
  user_id: z.string().nullable(),
  day_index: z.number(),
  meal: MealSchema,
  name: z.string(),
  ingredients: z.array(StoredIngredientSchema),
  estimated_cost_cents: z.number(),
  recipe_steps: z.array(z.string()).nullable(),
  /** Recomendaciones de la receta; undefined si la base de datos aún no tiene la columna. */
  recipe_tips: z.array(z.string()).nullable().optional(),
  is_leftover: z.boolean(),
  leftover_from_id: z.string().nullable(),
  cooked_at: z.string().nullable(),
  /** Por persona; null en menús anteriores a la nutrición. */
  nutrition: NutritionSchema.nullable().catch(null),
});
export type DishRow = z.infer<typeof DishRowSchema>;

export type MenuDish = DishRow & {
  /** Otro platillo lo aprovecha como sobrante: se cocina porción doble (FR-016). */
  isDoublePortion: boolean;
  leftoverOrigin: { day_index: number; meal: Meal } | null;
};

export type MenuWithDishes = { menu: MenuRow; dishes: MenuDish[] };

const MENU_COLUMNS = "id, household_id, user_id, start_date, status, budget_cents, household_size, created_at";
const DISH_COLUMNS_BASE =
  "id, menu_id, household_id, user_id, day_index, meal, name, ingredients, estimated_cost_cents, recipe_steps, is_leftover, leftover_from_id, cooked_at";
const DISH_COLUMNS = `${DISH_COLUMNS_BASE}, nutrition`;
const DISH_COLUMNS_FULL = `${DISH_COLUMNS}, recipe_tips`;

type SelectResult = { data: unknown; error: { code?: string } | null };

/** Si aún no se aplican las migraciones, las columnas nuevas no existen (42703): se lee sin ellas. */
async function selectDishes(run: (columns: string) => PromiseLike<SelectResult>): Promise<SelectResult> {
  let result = await run(DISH_COLUMNS_FULL);
  for (const columns of [DISH_COLUMNS, DISH_COLUMNS_BASE]) {
    if (result.error?.code !== "42703") {
      break;
    }
    result = await run(columns);
  }
  return result;
}

const mealOrder = (meal: Meal) => MEALS.indexOf(meal);

async function loadDishes(supabase: SupabaseServerClient, menuId: string): Promise<MenuDish[]> {
  const { data, error } = await selectDishes((columns) => supabase.from("menu_dishes").select(columns).eq("menu_id", menuId));
  if (error) {
    throw new Error("No se pudieron leer los platillos.");
  }
  const rows = z.array(DishRowSchema).parse(data);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const referenced = new Set(rows.flatMap((row) => (row.leftover_from_id ? [row.leftover_from_id] : [])));
  return rows
    .map((row) => {
      const origin = row.leftover_from_id ? byId.get(row.leftover_from_id) : undefined;
      return {
        ...row,
        isDoublePortion: referenced.has(row.id),
        leftoverOrigin: origin ? { day_index: origin.day_index, meal: origin.meal } : null,
      };
    })
    .sort((a, b) => a.day_index - b.day_index || mealOrder(a.meal) - mealOrder(b.meal));
}

/** Menú activo del hogar de `userId` con sus 45 platillos ordenados por día y comida. */
export async function getActiveMenu(supabase: SupabaseServerClient, userId: string): Promise<MenuWithDishes | null> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await supabase
    .from("menus")
    .select(MENU_COLUMNS)
    .eq(scope.column, scope.value)
    .eq("status", "activo")
    .maybeSingle();
  if (error) {
    throw new Error("No se pudo leer el menú.");
  }
  if (!data) {
    return null;
  }
  const menu = MenuRowSchema.parse(data);
  return { menu, dishes: await loadDishes(supabase, menu.id) };
}

/** Un menú por id (RLS: del hogar o, en solo lectura, del superadministrador). */
export async function getMenuById(supabase: SupabaseServerClient, menuId: string): Promise<MenuWithDishes | null> {
  const { data } = await supabase.from("menus").select(MENU_COLUMNS).eq("id", menuId).maybeSingle();
  const parsed = MenuRowSchema.safeParse(data);
  if (!parsed.success) {
    return null;
  }
  return { menu: parsed.data, dishes: await loadDishes(supabase, parsed.data.id) };
}

/** Un platillo con su menú; `isOwner` (es de su hogar) decide si se muestran acciones (FR-030). */
export async function getDish(supabase: SupabaseServerClient, userId: string, dishId: string) {
  const { data } = await selectDishes((columns) => supabase.from("menu_dishes").select(columns).eq("id", dishId).maybeSingle());
  const dish = DishRowSchema.safeParse(data);
  if (!dish.success) {
    return null;
  }
  const result = await getMenuById(supabase, dish.data.menu_id);
  const full = result?.dishes.find((item) => item.id === dishId);
  if (!result || !full) {
    return null;
  }
  return { dish: full, menu: result.menu, dishes: result.dishes, isOwner: await isOwnHousehold(supabase, userId, dish.data.household_id) };
}

export type MenuHistoryEntry = MenuRow & { totalCents: number };

/** Menús anteriores (`historico`) con el total de su lista de compras. */
export async function listMenuHistory(supabase: SupabaseServerClient, userId: string): Promise<MenuHistoryEntry[]> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await supabase
    .from("menus")
    .select(`${MENU_COLUMNS}, shopping_items(price_cents)`)
    .eq(scope.column, scope.value)
    .eq("status", "historico")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error("No se pudo leer el historial.");
  }
  const rows = z
    .array(MenuRowSchema.extend({ shopping_items: z.array(z.object({ price_cents: z.number() })) }))
    .parse(data);
  return rows.map(({ shopping_items, ...menu }) => ({
    ...menu,
    totalCents: shopping_items.reduce((sum, item) => sum + item.price_cents, 0),
  }));
}
