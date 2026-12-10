import { describe, expect, it } from "vitest";
import { validateMenu, type ValidationPantryItem } from "@/modules/menu/lib/validate-menu";
import { buildMenu, ingredient } from "./fixtures/menu";

// T105 — reglas del menú y su precedencia.
const TODAY = "2026-12-08";
const profile = { restrictions: ["sin mariscos"], dislikedIngredients: [], budgetCents: 150_000 };
const pantryItem = (normalized_name: string, expires_on: string | null = null): ValidationPantryItem => ({
  name: normalized_name,
  normalized_name,
  quantity: 1,
  unit: "kg",
  expires_on,
});
const fromPantry = (normalized_name: string) =>
  ingredient({ name: normalized_name, normalized_name, from_pantry: true, est_unit_price_cents: null });
const run = (menu = buildMenu(), pantry: ValidationPantryItem[] = [], totalCents = 100_000) =>
  validateMenu({ menu, pantry, profile, shopping: { totalCents }, startDate: TODAY, today: TODAY });

describe("validateMenu", () => {
  it("un menú válido devuelve []", () => {
    expect(run()).toEqual([]);
  });

  it("RN1: un producto utilizable que no aparece con from_pantry", () => {
    expect(run(buildMenu(), [pantryItem("frijol")])).toEqual([{ rule: "RN1", item: "frijol" }]);
  });

  it("RN1: basta con que cada producto aparezca al menos una vez", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 0 && meal === "comida" ? { ...dish, ingredients: [fromPantry("frijol"), fromPantry("papa")] } : dish,
    );
    expect(run(menu, [pantryItem("frijol"), pantryItem("papa")])).toEqual([]);
  });

  it("RN1: un producto bloqueado por RN3 o caducado no cuenta como utilizable", () => {
    expect(run(buildMenu(), [pantryItem("camaron"), pantryItem("leche", "2026-12-01")])).toEqual([]);
  });

  it("RN2: el total supera el presupuesto, con el excedente", () => {
    expect(run(buildMenu(), [], 160_000)).toEqual([{ rule: "RN2", overBudgetCents: 10_000 }]);
  });

  it("RN3: un ingrediente prohibido", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 1 && meal === "cena" ? { ...dish, ingredients: [ingredient({ name: "Camarones", normalized_name: "camaron" })] } : dish,
    );
    expect(run(menu)).toEqual([{ rule: "RN3", dish: "Platillo 1 cena", ingredient: "Camarones" }]);
  });

  it("caducidad: un producto por caducar que se usa después de su fecha", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 5 && meal === "comida" ? { ...dish, ingredients: [fromPantry("espinaca")] } : dish,
    );
    expect(run(menu, [pantryItem("espinaca", "2026-12-10")])).toEqual([
      { rule: "caducidad", item: "espinaca", expiresOn: "2026-12-10" },
    ]);
    const early = buildMenu((dish, day, meal) =>
      day === 1 && meal === "comida" ? { ...dish, ingredients: [fromPantry("espinaca")] } : dish,
    );
    expect(run(early, [pantryItem("espinaca", "2026-12-10")])).toEqual([]);
  });

  it("sobrantes: un sobrante con ingredientes", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 2 && meal === "comida" ? { ...dish, is_leftover: true, leftover_from: { day_index: 1, meal: "cena" } } : dish,
    );
    expect(run(menu)).toEqual([{ rule: "sobrantes", dish: "Platillo 2 comida" }]);
  });

  it("ordena por precedencia RN3 > RN2 > RN1", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 0 && meal === "desayuno" ? { ...dish, ingredients: [ingredient({ name: "Atún", normalized_name: "atun" })] } : dish,
    );
    const rules = run(menu, [pantryItem("frijol")], 200_000).map((violation) => violation.rule);
    expect(rules).toEqual(["RN3", "RN2", "RN1"]);
  });
});
