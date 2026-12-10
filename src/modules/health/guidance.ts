import type { Nutrition } from "@/modules/menu/schemas";
import { CONDITION_RULES, type HealthCondition, type NutritionTargets } from "./conditions";

/** Alimentos prohibidos por los padecimientos (se suman a las restricciones, RN3). */
export function conditionAvoidTerms(conditions: readonly HealthCondition[]): string[] {
  return [...new Set(conditions.flatMap((condition) => CONDITION_RULES[condition].avoid))];
}

/** Metas combinadas: el tope más estricto y el mínimo más alto. */
export function mergeTargets(conditions: readonly HealthCondition[]): NutritionTargets {
  const merged: NutritionTargets = {};
  for (const condition of conditions) {
    const { maxCarbsPerDish, maxFatPerDish, minFiberPerDay, minProteinPerDay } = CONDITION_RULES[condition].targets;
    if (maxCarbsPerDish !== undefined) merged.maxCarbsPerDish = Math.min(merged.maxCarbsPerDish ?? Infinity, maxCarbsPerDish);
    if (maxFatPerDish !== undefined) merged.maxFatPerDish = Math.min(merged.maxFatPerDish ?? Infinity, maxFatPerDish);
    if (minFiberPerDay !== undefined) merged.minFiberPerDay = Math.max(merged.minFiberPerDay ?? 0, minFiberPerDay);
    if (minProteinPerDay !== undefined) merged.minProteinPerDay = Math.max(merged.minProteinPerDay ?? 0, minProteinPerDay);
  }
  return merged;
}

export type HealthWarning = { label: string; detail: string };

/** Avisos de un platillo que rebasa las metas por persona. */
export function dishHealthWarnings(nutrition: Nutrition | null, targets: NutritionTargets): HealthWarning[] {
  if (!nutrition) {
    return [];
  }
  const warnings: HealthWarning[] = [];
  if (targets.maxCarbsPerDish !== undefined && nutrition.carbs_g > targets.maxCarbsPerDish) {
    warnings.push({
      label: "Alto en carbohidratos",
      detail: `${Math.round(nutrition.carbs_g)} g por persona; tu meta es de ${targets.maxCarbsPerDish} g por platillo. Sirve menos tortilla, arroz o pan y más verdura.`,
    });
  }
  if (targets.maxFatPerDish !== undefined && nutrition.fat_g > targets.maxFatPerDish) {
    warnings.push({
      label: "Alto en grasa",
      detail: `${Math.round(nutrition.fat_g)} g por persona; tu meta es de ${targets.maxFatPerDish} g por platillo. Usa menos aceite, crema o queso.`,
    });
  }
  return warnings;
}

/** Avisos del total del día por persona (fibra y proteína mínimas). */
export function dayHealthWarnings(total: Nutrition, targets: NutritionTargets): HealthWarning[] {
  const warnings: HealthWarning[] = [];
  if (targets.minFiberPerDay !== undefined && total.fiber_g < targets.minFiberPerDay) {
    warnings.push({
      label: "Poca fibra",
      detail: `${Math.round(total.fiber_g)} g de ${targets.minFiberPerDay} g al día. Agrega verduras, frijol, nopal o avena.`,
    });
  }
  if (targets.minProteinPerDay !== undefined && total.protein_g < targets.minProteinPerDay) {
    warnings.push({
      label: "Poca proteína",
      detail: `${Math.round(total.protein_g)} g de ${targets.minProteinPerDay} g al día. Agrega huevo, frijol, pollo o lácteos.`,
    });
  }
  return warnings;
}
