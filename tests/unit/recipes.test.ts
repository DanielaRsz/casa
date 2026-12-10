import { describe, expect, it } from "vitest";
import { DeleteRecipeSchema, SaveRecipeSchema, toSavedRecipe } from "@/modules/recipes/schemas";

// T147 — esquemas del recetario y copia independiente.
const ID = "3f2c1a8e-5b7d-4c9e-8f1a-2b3c4d5e6f70";

describe("SaveRecipeSchema y DeleteRecipeSchema", () => {
  it("exigen UUID", () => {
    expect(SaveRecipeSchema.safeParse({ dishId: ID }).success).toBe(true);
    expect(SaveRecipeSchema.safeParse({ dishId: "x" }).success).toBe(false);
    expect(DeleteRecipeSchema.safeParse({ id: ID }).success).toBe(true);
    expect(DeleteRecipeSchema.safeParse({}).success).toBe(false);
  });
});

describe("toSavedRecipe", () => {
  const ingredients = [{ name: "Frijol", normalized_name: "frijol", quantity: 500, unit: "g" as const }];
  const steps = ["Remoja el frijol.", "Cuécelo."];

  it("copia ingredientes y pasos como datos independientes", () => {
    const saved = toSavedRecipe({ id: ID, name: "Frijoles de olla", ingredients }, steps, 3);
    expect(saved).toEqual({ source_dish_id: ID, name: "Frijoles de olla", ingredients, steps, servings: 3 });
    ingredients[0]!.quantity = 999;
    steps.push("Otro paso");
    expect(saved.ingredients[0]?.quantity).toBe(500);
    expect(saved.steps).toHaveLength(2);
  });

  it("servings es el número de personas (1 a 8)", () => {
    expect(toSavedRecipe({ id: ID, name: "x", ingredients: [] }, ["a"], 8).servings).toBe(8);
  });
});
