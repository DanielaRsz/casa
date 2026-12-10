import { normalizeName } from "@/core/normalize";
import type { Unit } from "@/core/units";
import { evaluateMenu, type EvaluatedMenu, type MenuContext } from "../lib/evaluate-menu";
import { roundNutrition, sumNutrition } from "../lib/nutrition";
import { expandRestrictions } from "../lib/restrictions";
import { usablePantry } from "../lib/validate-menu";
import { MEALS, MENU_DAYS, type GeneratedMenu, type Meal, type Nutrition } from "../schemas";
import { SAMPLE_PRICES, type SampleDish, type SampleMenu } from "./types";

/** Platillo de muestra de un día: cada comida rota sus 5 opciones a lo largo de la quincena. */
export function sampleDishFor(sample: SampleMenu, day: number, meal: Meal): SampleDish {
  const options = sample[meal];
  const dish = options[day % options.length];
  if (!dish) {
    throw new Error(`El menú de muestra ${sample.id} no tiene platillos de ${meal}.`);
  }
  return dish;
}

/** Cantidad para todo el hogar: piezas completas; gramos y mililitros redondeados. */
function scale(quantity: number, unit: Unit, householdSize: number): number {
  const total = quantity * householdSize;
  return unit === "pieza" || unit === "paquete" ? Math.ceil(total - 1e-9) : Math.round(total);
}

/** Convierte un menú de muestra en los 45 platillos del hogar, marcando lo que hay en la alacena. */
export function buildSampleMenu(sample: SampleMenu, householdSize: number, pantryNames: ReadonlySet<string>): GeneratedMenu {
  const dishes = Array.from({ length: MENU_DAYS }, (_, day) =>
    MEALS.map((meal) => {
      const dish = sampleDishFor(sample, day, meal);
      return {
        day_index: day,
        meal,
        name: dish.name,
        ingredients: dish.ingredients.map(([name, quantity, unit]) => {
          const normalized_name = normalizeName(name);
          return {
            name,
            normalized_name,
            quantity: scale(quantity, unit, householdSize),
            unit,
            from_pantry: pantryNames.has(normalized_name),
            est_unit_price_cents: SAMPLE_PRICES[name],
          };
        }),
        is_leftover: false,
        leftover_from: null,
        nutrition: dish.nutrition,
      };
    }),
  ).flat();
  return { dishes };
}

export type SamplePreview = {
  evaluated: EvaluatedMenu;
  totalCents: number;
  /** Ingredientes que chocan con las restricciones o lo que no le gusta al usuario (RN3). */
  conflicts: string[];
  /** Cuánto rebasa el presupuesto, o null si cabe (RN2). */
  overBudgetCents: number | null;
};

/** Evalúa un menú de muestra con la alacena, los precios y el perfil del usuario, sin IA. */
export function previewSampleMenu(sample: SampleMenu, context: MenuContext, startDate: string, today: string): SamplePreview {
  const blocked = expandRestrictions(context.profile.restrictions, context.profile.dislikedIngredients, context.profile.healthConditions);
  const pantryNames = new Set(usablePantry(context.pantry, blocked, today).map((item) => item.normalized_name));
  const menu = buildSampleMenu(sample, context.profile.householdSize, pantryNames);
  const evaluated = evaluateMenu(menu, context, startDate, today);
  const conflicts = [...new Set(evaluated.violations.flatMap((v) => (v.rule === "RN3" && !v.byName ? [v.ingredient] : [])))];
  const overBudget = evaluated.violations.find((v) => v.rule === "RN2");
  return {
    evaluated,
    totalCents: evaluated.shopping.totalCents,
    conflicts,
    overBudgetCents: overBudget?.rule === "RN2" ? overBudget.overBudgetCents : null,
  };
}

/** Promedio diario por persona: el promedio de cada comida (sus opciones rotan) sumado. */
export function averageDayNutrition(sample: SampleMenu): Nutrition {
  const perMeal = MEALS.map((meal) => {
    const { total } = sumNutrition(sample[meal].map((dish) => dish.nutrition));
    const count = sample[meal].length;
    return roundNutrition({
      kcal: total.kcal / count,
      protein_g: total.protein_g / count,
      carbs_g: total.carbs_g / count,
      fat_g: total.fat_g / count,
      fiber_g: total.fiber_g / count,
    });
  });
  return sumNutrition(perMeal).total;
}
