import { normalizeName } from "@/core/normalize";
import { lineCostCents, toBaseUnit, type BaseUnit } from "@/core/units";
import {
  buildShoppingList,
  priceKey,
  type RememberedPrice,
  type ShoppingLine,
} from "@/modules/shopping/lib/build-shopping-list";
import type { HealthCondition } from "@/modules/health/conditions";
import type { HouseholdMember } from "@/modules/household/members";
import type { GeneratedDish, GeneratedMenu } from "../schemas";
import { validateMenu, type MenuViolation, type ValidationPantryItem } from "./validate-menu";

export type MenuContext = {
  profile: {
    restrictions: string[];
    dislikedIngredients: string[];
    favoriteDishes: string[];
    budgetCents: number;
    householdSize: number;
    /** Padecimientos: suman alimentos prohibidos y metas de nutrición. */
    healthConditions?: readonly HealthCondition[];
    /** Integrantes con sus metas de calorías y macros. */
    members?: readonly HouseholdMember[];
  };
  /** Toda la alacena, incluidos los caducados (se filtran al validar). */
  pantry: ValidationPantryItem[];
  prices: Map<string, RememberedPrice>;
};

export type EvaluatedMenu = {
  dishes: GeneratedDish[];
  shopping: { items: ShoppingLine[]; totalCents: number };
  violations: MenuViolation[];
  aiEstimates: Map<string, number>;
};

/** Normaliza los nombres y vacía los ingredientes de los sobrantes. */
export function sanitizeDishes(dishes: GeneratedDish[]): GeneratedDish[] {
  return dishes.map((dish) => ({
    ...dish,
    name: dish.name.trim(),
    ingredients: dish.is_leftover
      ? []
      : dish.ingredients.map((ingredient) => ({
          ...ingredient,
          name: ingredient.name.trim(),
          normalized_name: normalizeName(ingredient.normalized_name || ingredient.name),
        })),
  }));
}

/** Estimaciones de precio de la IA por clave de precio (la primera que aparezca). */
export function collectEstimates(dishes: GeneratedDish[]): Map<string, number> {
  const estimates = new Map<string, number>();
  for (const dish of dishes) {
    for (const ingredient of dish.ingredients) {
      const key = priceKey(ingredient.normalized_name, toBaseUnit(1, ingredient.unit).unit);
      if (ingredient.est_unit_price_cents !== null && !estimates.has(key)) {
        estimates.set(key, ingredient.est_unit_price_cents);
      }
    }
  }
  return estimates;
}

/** Construye la lista de compras del menú y valida sus reglas (RN1 a RN3). */
export function evaluateMenu(menu: GeneratedMenu, context: MenuContext, startDate: string, today: string): EvaluatedMenu {
  const dishes = sanitizeDishes(menu.dishes);
  const aiEstimates = collectEstimates(dishes);
  const shopping = buildShoppingList({ dishes, pantry: context.pantry, prices: context.prices, aiEstimates, today });
  const violations = validateMenu({ menu: { dishes }, pantry: context.pantry, profile: context.profile, shopping, startDate, today });
  return { dishes, shopping, violations, aiEstimates };
}

/** Costo estimado de un platillo: solo lo que no viene de la alacena. */
export function dishCostCents(dish: Pick<GeneratedDish, "ingredients">, prices: Map<string, RememberedPrice>, estimates: Map<string, number>): number {
  return dish.ingredients
    .filter((ingredient) => !ingredient.from_pantry)
    .reduce((sum, ingredient) => {
      const base: BaseUnit = toBaseUnit(1, ingredient.unit).unit;
      const key = priceKey(ingredient.normalized_name, base);
      const unitPrice = prices.get(key)?.price_cents ?? estimates.get(key) ?? ingredient.est_unit_price_cents ?? 0;
      return sum + lineCostCents(ingredient.quantity, ingredient.unit, unitPrice);
    }, 0);
}

/** Puntaje para comparar intentos: menos violaciones graves es mejor (RN3 > RN2 > RN1). */
export function severity(violations: MenuViolation[]): [number, number, number] {
  const rn3 = violations.filter((v) => v.rule === "RN3").length;
  const rn2 = violations.reduce((sum, v) => sum + (v.rule === "RN2" ? v.overBudgetCents : 0), 0);
  const rest = violations.filter((v) => v.rule === "RN1" || v.rule === "caducidad" || v.rule === "sobrantes").length;
  return [rn3, rn2, rest];
}

export function isBetterOrEqual(a: MenuViolation[], b: MenuViolation[]): boolean {
  const [a3, a2, a1] = severity(a);
  const [b3, b2, b1] = severity(b);
  if (a3 !== b3) return a3 < b3;
  if (a2 !== b2) return a2 < b2;
  return a1 <= b1;
}
