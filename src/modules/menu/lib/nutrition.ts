import { NUTRIENTS, type Nutrition } from "../schemas";

export const NUTRIENT_LABEL: Record<keyof Nutrition, { short: string; grid: string; long: string; unit: string }> = {
  kcal: { short: "kcal", grid: "Calorías", long: "Calorías", unit: "kcal" },
  protein_g: { short: "Prot", grid: "Proteína", long: "Proteína", unit: "g" },
  carbs_g: { short: "Carb", grid: "Carbos", long: "Carbohidratos", unit: "g" },
  fat_g: { short: "Grasa", grid: "Grasa", long: "Grasa", unit: "g" },
  fiber_g: { short: "Fibra", grid: "Fibra", long: "Fibra", unit: "g" },
};

export const ZERO_NUTRITION: Nutrition = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };

/** kcal enteras y gramos con un decimal. */
export function roundNutrition(nutrition: Nutrition): Nutrition {
  return {
    kcal: Math.round(nutrition.kcal),
    protein_g: Math.round(nutrition.protein_g * 10) / 10,
    carbs_g: Math.round(nutrition.carbs_g * 10) / 10,
    fat_g: Math.round(nutrition.fat_g * 10) / 10,
    fiber_g: Math.round(nutrition.fiber_g * 10) / 10,
  };
}

/**
 * Suma la nutrición por persona de varios platillos (p. ej. los tres de un día). `missing` cuenta
 * los platillos sin datos (menús anteriores a la nutrición), para avisar que el total es parcial.
 */
export function sumNutrition(items: (Nutrition | null)[]): { total: Nutrition; missing: number } {
  let missing = 0;
  const total = { ...ZERO_NUTRITION };
  for (const item of items) {
    if (!item) {
      missing += 1;
      continue;
    }
    for (const key of NUTRIENTS) {
      total[key] += item[key];
    }
  }
  return { total: roundNutrition(total), missing };
}

/** «12.5 g» o «540 kcal», con formato es-MX. */
export function formatNutrient(key: keyof Nutrition, value: number): string {
  const digits = key === "kcal" ? 0 : 1;
  const number = value.toLocaleString("es-MX", { maximumFractionDigits: digits });
  return `${number} ${NUTRIENT_LABEL[key].unit}`;
}
