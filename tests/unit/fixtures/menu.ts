import type { DishIngredient, GeneratedDish, GeneratedMenu, Meal } from "@/modules/menu/schemas";
import { MEALS } from "@/modules/menu/schemas";

export const ingredient = (overrides: Partial<DishIngredient> = {}): DishIngredient => ({
  name: "Arroz",
  normalized_name: "arroz",
  quantity: 200,
  unit: "g",
  from_pantry: false,
  est_unit_price_cents: 3000,
  ...overrides,
});

/** Menú válido de 45 platillos; `tweak` permite cambiar platillos concretos. */
export function buildMenu(tweak: (dish: GeneratedDish, day: number, meal: Meal) => GeneratedDish = (d) => d): GeneratedMenu {
  const dishes = Array.from({ length: 15 }, (_, day) =>
    MEALS.map((meal) =>
      tweak(
        {
          day_index: day,
          meal,
          name: `Platillo ${day} ${meal}`,
          ingredients: [ingredient()],
          is_leftover: false,
          leftover_from: null,
          nutrition: { kcal: 500, protein_g: 20, carbs_g: 60, fat_g: 15, fiber_g: 6 },
        },
        day,
        meal,
      ),
    ),
  ).flat();
  return { dishes };
}
