import { describe, expect, it } from "vitest";
import { averageDayNutrition, buildSampleMenu, previewSampleMenu } from "@/modules/menu/samples/build";
import { findSampleMenu, SAMPLE_MENUS } from "@/modules/menu/samples/data";
import { GeneratedMenuSchema, MEALS } from "@/modules/menu/schemas";

const TODAY = "2026-12-08";
const context = (overrides: Partial<{ restrictions: string[]; dislikedIngredients: string[]; budgetCents: number; householdSize: number }> = {}) => ({
  profile: { restrictions: [], dislikedIngredients: [], favoriteDishes: [], budgetCents: 500_000, householdSize: 2, ...overrides },
  pantry: [{ name: "Arroz", normalized_name: "arroz", quantity: 5, unit: "kg" as const, expires_on: null }],
  prices: new Map(),
});

describe("menús de muestra", () => {
  it("tienen ids únicos y 5 platillos por comida", () => {
    expect(new Set(SAMPLE_MENUS.map((sample) => sample.id)).size).toBe(SAMPLE_MENUS.length);
    for (const sample of SAMPLE_MENUS) {
      for (const meal of MEALS) {
        expect(sample[meal]).toHaveLength(5);
      }
    }
  });

  it.each(SAMPLE_MENUS.map((sample) => [sample.id, sample] as const))("%s produce un menú válido de 45 platillos", (_id, sample) => {
    const menu = buildSampleMenu(sample, 3, new Set());
    expect(GeneratedMenuSchema.safeParse(menu).success).toBe(true);
  });

  it("ajusta las cantidades al hogar y redondea piezas hacia arriba", () => {
    const sample = findSampleMenu("economico")!;
    const one = buildSampleMenu(sample, 1, new Set());
    const three = buildSampleMenu(sample, 3, new Set());
    const atun = (menu: typeof one) => menu.dishes.flatMap((d) => d.ingredients).find((i) => i.normalized_name === "atun");
    expect(atun(one)?.quantity).toBe(1);
    expect(atun(three)?.quantity).toBe(3); // 0.7 × 3 = 2.1 → 3 latas
    expect(three.dishes[0]?.ingredients.find((i) => i.normalized_name === "jitomate")?.quantity).toBe(240);
  });

  it("marca lo que hay en la alacena y no lo cobra", () => {
    const preview = previewSampleMenu(findSampleMenu("economico")!, context(), TODAY, TODAY);
    const rice = preview.evaluated.dishes.flatMap((d) => d.ingredients).filter((i) => i.normalized_name === "arroz");
    expect(rice.length).toBeGreaterThan(0);
    expect(rice.every((i) => i.from_pantry)).toBe(true);
    expect(preview.evaluated.shopping.items.some((line) => line.normalized_name === "arroz")).toBe(false);
    expect(preview.totalCents).toBeGreaterThan(0);
  });

  it("detecta choques con lo que no le gusta y con el presupuesto", () => {
    const preview = previewSampleMenu(findSampleMenu("economico")!, context({ dislikedIngredients: ["atún"], budgetCents: 10_000 }), TODAY, TODAY);
    expect(preview.conflicts).toContain("Atún");
    expect(preview.overBudgetCents).toBeGreaterThan(0);
  });

  it("el vegetariano no lleva carne, pollo ni pescado", () => {
    const preview = previewSampleMenu(findSampleMenu("vegetariano")!, context({ restrictions: ["vegetariano"] }), TODAY, TODAY);
    expect(preview.conflicts).toEqual([]);
  });

  it("el promedio diario es razonable y el alto en proteína tiene más proteína", () => {
    for (const sample of SAMPLE_MENUS) {
      const day = averageDayNutrition(sample);
      expect(day.kcal).toBeGreaterThan(1100);
      expect(day.kcal).toBeLessThan(2400);
      expect(day.fiber_g).toBeGreaterThan(15);
    }
    expect(averageDayNutrition(findSampleMenu("alto-en-proteina")!).protein_g).toBeGreaterThan(
      averageDayNutrition(findSampleMenu("economico")!).protein_g + 20,
    );
  });
});
