import { describe, expect, it, vi } from "vitest";
import { saveRecipeCore, type SaveRecipeDeps } from "@/modules/recipes/lib/save-recipe";
import { ok } from "@/core/result";

// T150 — saveRecipe delega en ensureRecipeSteps y respeta la propiedad (FR-030).
const OWNER = "owner-id";

function deps(overrides: Partial<SaveRecipeDeps> = {}) {
  return {
    loadDish: vi.fn(async () => ({
      id: "dish-1",
      household_id: OWNER,
      name: "Tinga",
      ingredients: [{ name: "Pollo", quantity: 1, unit: "kg" as const }],
      recipe_steps: null,
      household_size: 4,
    })),
    loadBlocked: vi.fn(async () => []),
    consumeQuota: vi.fn(async () => ok(10)),
    generate: vi.fn(async () => ok({ steps: ["Cuece el pollo."] })),
    saveSteps: vi.fn(async () => true),
    loadIngredients: vi.fn(async () => [{ name: "Pollo", normalized_name: "pollo", quantity: 1, unit: "kg" as const }]),
    findSaved: vi.fn(async () => null),
    insertSaved: vi.fn(async () => "recipe-1"),
    ...overrides,
  } satisfies SaveRecipeDeps;
}

describe("saveRecipeCore", () => {
  it("con un platillo ajeno (incluido el superadministrador) da PROHIBIDO sin generar, consumir ni insertar", async () => {
    const d = deps();
    const result = await saveRecipeCore("superadmin-id", "dish-1", d);
    expect(result).toMatchObject({ ok: false, error: { code: "PROHIBIDO" } });
    expect(d.generate).not.toHaveBeenCalled();
    expect(d.consumeQuota).not.toHaveBeenCalled();
    expect(d.insertSaved).not.toHaveBeenCalled();
  });

  it("genera los pasos si faltan e inserta una copia con servings = personas", async () => {
    const d = deps();
    const result = await saveRecipeCore(OWNER, "dish-1", d);
    expect(result).toEqual({ ok: true, data: { id: "recipe-1" } });
    expect(d.insertSaved).toHaveBeenCalledWith(
      expect.objectContaining({ source_dish_id: "dish-1", steps: ["Cuece el pollo."], servings: 4 }),
    );
  });

  it("si ya estaba guardada devuelve la existente sin duplicar", async () => {
    const d = deps({ findSaved: vi.fn(async () => "recipe-0") });
    expect(await saveRecipeCore(OWNER, "dish-1", d)).toEqual({ ok: true, data: { id: "recipe-0" } });
    expect(d.insertSaved).not.toHaveBeenCalled();
  });
});
