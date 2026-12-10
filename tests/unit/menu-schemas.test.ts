import { describe, expect, it } from "vitest";
import { GeneratedMenuSchema, RecipeStepsSchema } from "@/modules/menu/schemas";
import { buildMenu } from "./fixtures/menu";

// T102 — esquemas del menú y de la receta.
describe("GeneratedMenuSchema", () => {
  it("acepta un menú de 45 platillos con día × comida únicos", () => {
    expect(GeneratedMenuSchema.safeParse(buildMenu()).success).toBe(true);
  });

  it("rechaza menos o más de 45 platillos", () => {
    const menu = buildMenu();
    expect(GeneratedMenuSchema.safeParse({ dishes: menu.dishes.slice(1) }).success).toBe(false);
    expect(GeneratedMenuSchema.safeParse({ dishes: [...menu.dishes, menu.dishes[0]] }).success).toBe(false);
  });

  it("rechaza combinaciones día × comida repetidas", () => {
    const menu = buildMenu((dish, day, meal) => (day === 3 && meal === "cena" ? { ...dish, meal: "comida" } : dish));
    const result = GeneratedMenuSchema.safeParse(menu);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toMatch(/repetido/);
  });

  it("exige que leftover_from apunte a un platillo anterior", () => {
    const valid = buildMenu((dish, day, meal) =>
      day === 2 && meal === "comida"
        ? { ...dish, is_leftover: true, ingredients: [], leftover_from: { day_index: 1, meal: "cena" } }
        : dish,
    );
    expect(GeneratedMenuSchema.safeParse(valid).success).toBe(true);

    const future = buildMenu((dish, day, meal) =>
      day === 2 && meal === "comida"
        ? { ...dish, is_leftover: true, ingredients: [], leftover_from: { day_index: 2, meal: "cena" } }
        : dish,
    );
    expect(GeneratedMenuSchema.safeParse(future).error?.issues[0]?.message).toMatch(/anterior/);
  });

  it("exige coherencia entre is_leftover y leftover_from", () => {
    const menu = buildMenu((dish, day, meal) => (day === 5 && meal === "cena" ? { ...dish, is_leftover: true } : dish));
    expect(GeneratedMenuSchema.safeParse(menu).success).toBe(false);
  });
});

describe("RecipeStepsSchema", () => {
  it("acepta de 1 a 20 pasos no vacíos", () => {
    expect(RecipeStepsSchema.safeParse({ steps: ["Lava el arroz."] }).success).toBe(true);
    expect(RecipeStepsSchema.safeParse({ steps: [] }).success).toBe(false);
    expect(RecipeStepsSchema.safeParse({ steps: [""] }).success).toBe(false);
    expect(RecipeStepsSchema.safeParse({ steps: Array.from({ length: 21 }, () => "Paso") }).success).toBe(false);
  });
});
