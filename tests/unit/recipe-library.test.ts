import { describe, expect, it } from "vitest";
import type { AdvisorContext } from "@/modules/foods/advisor";
import { HouseholdMemberSchema, memberPortions } from "@/modules/household/members";
import { estimateNutrition } from "@/modules/recipes/lib/estimate-nutrition";
import { EXPLORE_RECIPES, findExploreRecipe, scaleQuantity, slugify, type ExploreRecipe } from "@/modules/recipes/lib/explore";
import { balancedDay, blockReason, householdTarget, recommend, type Recommendation } from "@/modules/recipes/lib/recommend";
import { ManualRecipeSchema } from "@/modules/recipes/schemas";
import { MEALS, type Meal } from "@/modules/menu/schemas";

const EMPTY: AdvisorContext = { members: [], conditions: [], restrictions: [], disliked: [] };

describe("recetas de ejemplo", () => {
  it("reúne los platillos de los menús de ejemplo sin repetir y con slug único", () => {
    expect(EXPLORE_RECIPES.length).toBeGreaterThanOrEqual(50);
    expect(new Set(EXPLORE_RECIPES.map((recipe) => recipe.slug)).size).toBe(EXPLORE_RECIPES.length);
    const first = EXPLORE_RECIPES[0]!;
    expect(findExploreRecipe(slugify(first.name))?.name).toBe(first.name);
  });

  it("escala cantidades al hogar con piezas completas", () => {
    expect(scaleQuantity(0.7, "pieza", 3)).toBe(3);
    expect(scaleQuantity(80, "g", 3)).toBe(240);
  });
});

describe("recomendaciones", () => {
  const target = householdTarget([]);
  it("da recetas por comida, sin las prohibidas, y arma un día balanceado", () => {
    const context: AdvisorContext = { ...EMPTY, restrictions: ["sin huevo"] };
    const options = Object.fromEntries(MEALS.map((meal) => [meal, recommend(EXPLORE_RECIPES, meal, target, context, 5)])) as Record<Meal, Recommendation<ExploreRecipe>[]>;
    for (const meal of MEALS) {
      expect(options[meal].length).toBeGreaterThan(0);
      for (const item of options[meal]) {
        expect(item.recipe.meal).toBe(meal);
        expect(item.recipe.ingredients.some((ingredient) => ingredient.name === "Huevo")).toBe(false);
      }
    }
    const day = balancedDay(options, target);
    expect(day?.dishes.map((item) => item.recipe.meal)).toEqual(["desayuno", "comida", "cena"]);
  });

  it("explica por qué alguien no debe comerla", () => {
    const recipe = { ingredients: [{ name: "Camarón" }] };
    const context: AdvisorContext = { ...EMPTY, members: [{ name: "Ana", conditions: [], restrictions: ["sin mariscos"] }] };
    expect(blockReason(recipe, context)).toContain("Ana");
    expect(blockReason(recipe, EMPTY)).toBeNull();
  });

  it("reparte porciones según la meta de cada integrante", () => {
    const big = HouseholdMemberSchema.parse({ id: "a", name: "Luis", sex: "hombre", age: 30, heightCm: 180, weightKg: 85, activity: "intensa", goal: "subir-musculo" });
    const small = HouseholdMemberSchema.parse({ id: "b", name: "Ana", age: 30, heightCm: 155, weightKg: 52, activity: "sedentaria", goal: "bajar-grasa" });
    const [luis, ana] = memberPortions([big, small], 600, 0.4);
    expect(luis!.factor).toBeGreaterThan(ana!.factor);
  });
});

describe("recetas manuales", () => {
  it("estima la nutrición por porción con el catálogo y lista lo que no encuentra", () => {
    const estimate = estimateNutrition([{ name: "Huevo", quantity: 4, unit: "pieza" }, { name: "Ingrediente raro", quantity: 1, unit: "pieza" }], 2);
    expect(estimate.perServing?.kcal).toBe(143);
    expect(estimate.missing).toEqual(["Ingrediente raro"]);
  });

  it("valida nombre, ingredientes y pasos (quitando pasos vacíos)", () => {
    const ok = ManualRecipeSchema.parse({ name: "Tacos", servings: "2", ingredients: [{ name: "Tortilla", quantity: "6", unit: "pieza" }], steps: ["Calienta", " "] });
    expect(ok.steps).toEqual(["Calienta"]);
    expect(ok.meal).toBeNull();
    expect(ManualRecipeSchema.safeParse({ name: "", servings: 2, ingredients: [], steps: [] }).success).toBe(false);
  });
});
