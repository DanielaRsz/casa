import { describe, expect, it, vi } from "vitest";
import { assertDishOwner } from "@/modules/menu/lib/assert-dish-owner";
import { ensureRecipeSteps, type DishForRecipe, type RecipeDeps } from "@/modules/menu/lib/ensure-recipe-steps";
import { ok } from "@/core/result";

// T160 — protección de propiedad del platillo (FR-030).
const OWNER = "owner-id";
const ADMIN = "superadmin-id";

const dish = (overrides: Partial<DishForRecipe> = {}): DishForRecipe => ({
  id: "dish-1",
  household_id: OWNER,
  name: "Enfrijoladas",
  ingredients: [{ name: "Frijol", quantity: 500, unit: "g" }],
  recipe_steps: null,
  household_size: 2,
  ...overrides,
});

function deps(loaded: DishForRecipe | null): RecipeDeps & { [K in keyof RecipeDeps]: ReturnType<typeof vi.fn> } {
  return {
    loadDish: vi.fn(async () => loaded),
    loadBlocked: vi.fn(async () => []),
    consumeQuota: vi.fn(async () => ok(59)),
    generate: vi.fn(async () => ok({ steps: ["1. Calienta los frijoles.", "Sirve."] })),
    saveSteps: vi.fn(async () => true),
  };
}

describe("assertDishOwner", () => {
  it("acepta al hogar del platillo y rechaza a cualquier otro, incluido el superadministrador (sin hogar visible)", () => {
    expect(assertDishOwner({ household_id: OWNER }, OWNER).ok).toBe(true);
    expect(assertDishOwner({ household_id: OWNER }, null)).toMatchObject({ ok: false, error: { code: "PROHIBIDO" } });
    expect(assertDishOwner({ household_id: OWNER }, ADMIN)).toMatchObject({ ok: false, error: { code: "PROHIBIDO" } });
  });
});

describe("ensureRecipeSteps", () => {
  it("con un platillo ajeno devuelve PROHIBIDO sin consumir cuota ni llamar a Gemini", async () => {
    const d = deps(dish());
    const result = await ensureRecipeSteps(ADMIN, "dish-1", d);
    expect(result).toMatchObject({ ok: false, error: { code: "PROHIBIDO" } });
    expect(d.consumeQuota).not.toHaveBeenCalled();
    expect(d.generate).not.toHaveBeenCalled();
    expect(d.saveSteps).not.toHaveBeenCalled();
  });

  it("con pasos ya guardados los devuelve sin consumir cuota", async () => {
    const d = deps(dish({ recipe_steps: ["Paso guardado"] }));
    const result = await ensureRecipeSteps(OWNER, "dish-1", d);
    expect(result.ok && result.data.steps).toEqual(["Paso guardado"]);
    expect(d.consumeQuota).not.toHaveBeenCalled();
    expect(d.generate).not.toHaveBeenCalled();
  });

  it("si faltan, consume 'receta', genera, limpia la numeración y guarda", async () => {
    const d = deps(dish());
    const result = await ensureRecipeSteps(OWNER, "dish-1", d);
    expect(d.consumeQuota).toHaveBeenCalledTimes(1);
    expect(d.saveSteps).toHaveBeenCalledWith("dish-1", ["Calienta los frijoles.", "Sirve."]);
    expect(result.ok && result.data.steps).toEqual(["Calienta los frijoles.", "Sirve."]);
  });

  it("un platillo inexistente da NO_ENCONTRADO", async () => {
    expect(await ensureRecipeSteps(OWNER, "x", deps(null))).toMatchObject({ ok: false, error: { code: "NO_ENCONTRADO" } });
  });
});
