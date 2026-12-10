import { describe, expect, it } from "vitest";
import { formatNutrient, roundNutrition, sumNutrition } from "@/modules/menu/lib/nutrition";
import { GeneratedMenuSchema } from "@/modules/menu/schemas";
import { toCreateMenuPayload } from "@/modules/menu/lib/generate-menu";
import { evaluateMenu } from "@/modules/menu/lib/evaluate-menu";
import { buildMenu } from "./fixtures/menu";

const a = { kcal: 500.4, protein_g: 20.04, carbs_g: 60, fat_g: 15, fiber_g: 6.26 };
const b = { kcal: 300, protein_g: 10, carbs_g: 40, fat_g: 5, fiber_g: 4 };

describe("nutrición", () => {
  it("redondea kcal a entero y gramos a un decimal", () => {
    expect(roundNutrition(a)).toEqual({ kcal: 500, protein_g: 20, carbs_g: 60, fat_g: 15, fiber_g: 6.3 });
  });

  it("suma el día y cuenta los platillos sin datos", () => {
    expect(sumNutrition([a, b, null])).toEqual({
      total: { kcal: 800, protein_g: 30, carbs_g: 100, fat_g: 20, fiber_g: 10.3 },
      missing: 1,
    });
  });

  it("da formato en español de México", () => {
    expect(formatNutrient("kcal", 1234.4)).toBe("1,234 kcal");
    expect(formatNutrient("fiber_g", 6.25)).toMatch(/^6\.[23] g$/);
  });

  it("el menú generado exige nutrición en cada platillo", () => {
    const menu = buildMenu();
    const withoutNutrition = { dishes: menu.dishes.map(({ nutrition: _n, ...dish }) => dish) };
    expect(GeneratedMenuSchema.safeParse(withoutNutrition).success).toBe(false);
    expect(GeneratedMenuSchema.safeParse(menu).success).toBe(true);
  });

  it("un sobrante hereda la nutrición de su platillo original", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 1 && meal === "comida"
        ? { ...dish, ingredients: [], is_leftover: true, leftover_from: { day_index: 0, meal: "cena" }, nutrition: b }
        : day === 0 && meal === "cena"
          ? { ...dish, nutrition: a }
          : dish,
    );
    const context = {
      profile: { restrictions: [], dislikedIngredients: [], favoriteDishes: [], budgetCents: 1_000_000, householdSize: 2 },
      pantry: [],
      prices: new Map(),
    };
    const payload = toCreateMenuPayload(evaluateMenu(menu, context, "2026-12-08", "2026-12-08"), context, "2026-12-08");
    const leftover = payload.dishes.find((dish) => dish.day_index === 1 && dish.meal === "comida");
    expect(leftover?.nutrition).toEqual(roundNutrition(a));
  });
});
