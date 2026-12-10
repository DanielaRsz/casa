import { addDays } from "@/core/dates";
import type { Unit } from "@/core/units";
import type { HealthCondition } from "@/modules/health/conditions";
import type { GeneratedDish } from "../schemas";
import { expandRestrictions, violatesRestrictions } from "./restrictions";
import { isTextSafe } from "./text-safety";

/** Umbral único de «por caducar», en días (data-model). */
export const POR_CADUCAR_DIAS = 3;

export type MenuViolation =
  | { rule: "RN3"; dish: string; ingredient: string; /** El problema está en el nombre del platillo. */ byName?: true }
  | { rule: "RN2"; overBudgetCents: number }
  | { rule: "RN1"; item: string }
  | { rule: "caducidad"; item: string; expiresOn: string }
  | { rule: "sobrantes"; dish: string };

export type ValidationPantryItem = {
  name: string;
  normalized_name: string;
  quantity: number;
  unit: Unit;
  expires_on: string | null;
};

export type ValidateMenuInput = {
  menu: { dishes: GeneratedDish[] };
  pantry: ValidationPantryItem[];
  profile: { restrictions: string[]; dislikedIngredients: string[]; budgetCents: number; healthConditions?: readonly HealthCondition[] };
  shopping: { totalCents: number };
  startDate: string;
  /** Hoy (YYYY-MM-DD, CDMX). */
  today: string;
};

const PRECEDENCE: MenuViolation["rule"][] = ["RN3", "RN2", "RN1", "caducidad", "sobrantes"];

/** Productos de la alacena que el menú debe aprovechar: no caducados y no bloqueados por RN3. */
export function usablePantry(pantry: ValidationPantryItem[], blocked: string[], today: string) {
  return pantry.filter(
    (item) => (item.expires_on === null || item.expires_on >= today) && !violatesRestrictions(item.normalized_name, blocked),
  );
}

/**
 * Verifica las reglas de negocio del menú y devuelve sus violaciones ordenadas por precedencia
 * RN3 > RN2 > RN1 (después, caducidad y sobrantes). Un menú válido devuelve `[]`.
 */
export function validateMenu({ menu, pantry, profile, shopping, startDate, today }: ValidateMenuInput): MenuViolation[] {
  const violations: MenuViolation[] = [];
  const blocked = expandRestrictions(profile.restrictions, profile.dislikedIngredients, profile.healthConditions);

  for (const dish of menu.dishes) {
    for (const ingredient of dish.ingredients) {
      if (violatesRestrictions(ingredient.normalized_name, blocked) || violatesRestrictions(ingredient.name, blocked)) {
        violations.push({ rule: "RN3", dish: dish.name, ingredient: ingredient.name });
      }
    }
    // El nombre también cuenta: «Camarones a la diabla» no pasa aunque la IA omita el camarón en
    // los ingredientes. Los sobrantes repiten el nombre del original, que ya se revisa.
    if (!dish.is_leftover && !isTextSafe(dish.name, blocked)) {
      violations.push({ rule: "RN3", dish: dish.name, ingredient: dish.name, byName: true });
    }
    if (dish.is_leftover && dish.ingredients.length > 0) {
      violations.push({ rule: "sobrantes", dish: dish.name });
    }
  }

  if (shopping.totalCents > profile.budgetCents) {
    violations.push({ rule: "RN2", overBudgetCents: shopping.totalCents - profile.budgetCents });
  }

  // Primer día (índice) en que cada producto de la alacena se usa con `from_pantry`.
  const firstUse = new Map<string, number>();
  for (const dish of menu.dishes) {
    for (const ingredient of dish.ingredients) {
      if (!ingredient.from_pantry) {
        continue;
      }
      const previous = firstUse.get(ingredient.normalized_name);
      if (previous === undefined || dish.day_index < previous) {
        firstUse.set(ingredient.normalized_name, dish.day_index);
      }
    }
  }

  const soon = addDays(today, POR_CADUCAR_DIAS);
  const seen = new Set<string>();
  for (const item of usablePantry(pantry, blocked, today)) {
    if (seen.has(item.normalized_name)) {
      continue;
    }
    seen.add(item.normalized_name);
    const day = firstUse.get(item.normalized_name);
    if (day === undefined) {
      violations.push({ rule: "RN1", item: item.name });
      continue;
    }
    if (item.expires_on !== null && item.expires_on <= soon && addDays(startDate, day) > item.expires_on) {
      violations.push({ rule: "caducidad", item: item.name, expiresOn: item.expires_on });
    }
  }

  return violations.sort((a, b) => PRECEDENCE.indexOf(a.rule) - PRECEDENCE.indexOf(b.rule));
}
