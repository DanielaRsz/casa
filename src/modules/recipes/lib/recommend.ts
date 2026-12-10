import { adviseFood, type AdvisorContext } from "@/modules/foods/advisor";
import { findFood } from "@/modules/foods/catalog";
import {
  averageTargets,
  DEFAULT_SHARE,
  formatPortion,
  MEAL_SHARE,
  memberPortions,
  REFERENCE_TARGETS,
  type HouseholdMember,
} from "@/modules/household/members";
import { sumNutrition } from "@/modules/menu/lib/nutrition";
import type { Meal, Nutrition } from "@/modules/menu/schemas";
import { normalizeName } from "@/core/normalize";

type Target = Pick<Nutrition, "kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g">;

export type RecommendableRecipe = {
  slug: string;
  name: string;
  meal: Meal | null;
  ingredients: { name: string }[];
  nutrition: Nutrition;
};

export type Recommendation<T extends RecommendableRecipe = RecommendableRecipe> = {
  recipe: T;
  score: number;
  /** Lo bueno: alta en fibra, buena proteína, le gusta a alguien… */
  highlights: string[];
  /** Ingredientes a moderar por algún padecimiento. */
  cautions: string[];
};

/** Meta diaria por persona del hogar (promedio de integrantes) o la de referencia. */
export function householdTarget(members: readonly HouseholdMember[]): Target {
  return averageTargets(members) ?? REFERENCE_TARGETS;
}

const shareOf = (meal: Meal | null) => (meal ? MEAL_SHARE[meal] : DEFAULT_SHARE);

/**
 * Evalúa qué tan bien encaja una receta en el hogar: calorías cerca de la parte del día de esa
 * comida, proteína y fibra suficientes, reparto de carbohidratos parecido a la meta y sin
 * ingredientes prohibidos. Devuelve null si alguien no debe comerla.
 */
export function scoreRecipe<T extends RecommendableRecipe>(
  recipe: T,
  target: Target,
  advisor: AdvisorContext,
): Recommendation<T> | null {
  const cautions: string[] = [];
  const highlights: string[] = [];
  for (const ingredient of recipe.ingredients) {
    const advice = adviseFood(ingredient.name, findFood(ingredient.name), advisor);
    if (advice.level === "evitar") return null;
    if (advice.level === "moderar") cautions.push(`${ingredient.name}: ${advice.reasons[0]?.text ?? "con moderación"}`);
    const liked = advice.reasons.find((reason) => reason.text.startsWith("¡Le encanta"));
    if (liked) highlights.push(liked.text.replace(/[¡!]/g, ""));
  }
  const nameLikers = advisor.members.filter((member) =>
    (member.likes ?? []).some((like) => normalizeName(recipe.name).includes(normalizeName(like))),
  );
  if (nameLikers.length > 0) highlights.push(`Favorito de ${nameLikers.map((member) => member.name).join(" y ")}`);

  const share = shareOf(recipe.meal);
  const { kcal, protein_g, carbs_g, fiber_g } = recipe.nutrition;
  const mealKcal = target.kcal * share;
  const kcalDev = Math.abs(kcal - mealKcal) / mealKcal;
  const proteinRatio = protein_g / (target.protein_g * share);
  const fiberRatio = fiber_g / (target.fiber_g * share);
  const carbShare = kcal > 0 ? (carbs_g * 4) / kcal : 0;
  const targetCarbShare = (target.carbs_g * 4) / target.kcal;

  const score =
    100 -
    kcalDev * 60 -
    Math.max(0, 1 - proteinRatio) * 40 -
    Math.max(0, 1 - fiberRatio) * 30 +
    Math.min(fiberRatio, 1.5) * 5 -
    Math.abs(carbShare - targetCarbShare) * 40 -
    cautions.length * 8 +
    (highlights.length > 0 ? 10 : 0);

  if (fiberRatio >= 1) highlights.push(`Alta en fibra (${Math.round(fiber_g)} g)`);
  if (proteinRatio >= 0.9) highlights.push(`Buena proteína (${Math.round(protein_g)} g)`);
  if (kcalDev <= 0.15) highlights.push("Calorías a la medida");
  return { recipe, score: Math.round(score), highlights: [...new Set(highlights)], cautions };
}

/** Las mejores recetas para una comida, de mayor a menor puntaje. */
export function recommend<T extends RecommendableRecipe>(
  recipes: readonly T[],
  meal: Meal,
  target: Target,
  advisor: AdvisorContext,
  limit = 4,
): Recommendation<T>[] {
  return recipes
    .filter((recipe) => recipe.meal === meal)
    .map((recipe) => scoreRecipe(recipe, target, advisor))
    .filter((item): item is Recommendation<T> => item !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export type BalancedDay<T extends RecommendableRecipe> = { dishes: Recommendation<T>[]; total: Nutrition; target: Target };

/** El día (desayuno, comida y cena) cuya suma queda más cerca de la meta en calorías, proteína y fibra. */
export function balancedDay<T extends RecommendableRecipe>(
  options: Record<Meal, Recommendation<T>[]>,
  target: Target,
): BalancedDay<T> | null {
  let best: { dishes: Recommendation<T>[]; total: Nutrition; error: number } | null = null;
  for (const breakfast of options.desayuno) {
    for (const lunch of options.comida) {
      for (const dinner of options.cena) {
        const dishes = [breakfast, lunch, dinner];
        const { total } = sumNutrition(dishes.map((item) => item.recipe.nutrition));
        const error =
          Math.abs(total.kcal - target.kcal) / target.kcal +
          Math.max(0, target.protein_g - total.protein_g) / target.protein_g +
          Math.max(0, target.fiber_g - total.fiber_g) / target.fiber_g;
        if (!best || error < best.error) best = { dishes, total, error };
      }
    }
  }
  return best ? { dishes: best.dishes, total: best.total, target } : null;
}

/** Primer motivo por el que alguien del hogar no debe comer la receta, o null. */
export function blockReason(recipe: Pick<RecommendableRecipe, "ingredients">, advisor: AdvisorContext): string | null {
  for (const ingredient of recipe.ingredients) {
    const advice = adviseFood(ingredient.name, findFood(ingredient.name), advisor);
    const reason = advice.reasons.find((item) => item.level === "evitar");
    if (reason) return `${ingredient.name}: ${reason.text.replace(/\.$/, "")}`;
  }
  return null;
}

/** «Ana 1¼ · Luis ¾»: porción sugerida de cada integrante con metas. */
export function portionLabels(members: readonly HouseholdMember[], kcal: number, meal: Meal | null): string[] {
  return memberPortions(members, kcal, shareOf(meal)).map(({ member, factor }) => `${member.name.split(" ")[0]} ${formatPortion(factor)}`);
}
