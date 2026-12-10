import { describe, expect, it, vi } from "vitest";
import { ensureRecipeSteps, type DishForRecipe, type RecipeDeps } from "@/modules/menu/lib/ensure-recipe-steps";
import { checkRecipeRequest, DISH_NOT_AVAILABLE_MESSAGE, generateScreenedRecipe, screenRecipeToSave } from "@/modules/menu/lib/safe-recipe";
import { mergeTastes } from "@/modules/household/members";
import { medicalBlocked, privateBlocked, type PrivateProfile } from "@/modules/profile/ai-context";
import { EXPLORE_RECIPES } from "@/modules/recipes/lib/explore";
import { saveExploreRecipeCore, type SaveExploreDeps } from "@/modules/recipes/lib/save-explore-recipe";
import { saveRecipeCore, type SaveRecipeDeps } from "@/modules/recipes/lib/save-recipe";
import { ok } from "@/core/result";
import { callStructured } from "@/core/ai/call-structured";
import { RecipeAiSchema } from "@/modules/menu/schemas";

// LIFE OS, Fase 0 (cierre): un platillo de ejemplo o aceptado por el usuario se valida en el
// servidor contra las restricciones privadas del hogar ANTES de enviar sus ingredientes a Gemini.

const provider = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("@/core/ai/client", () => ({ getGenAI: () => ({ models: { generateContent: provider.generateContent } }) }));
vi.mock("@/core/env", () => ({ serverEnv: () => ({ GEMINI_MODEL: "modelo-de-prueba", GEMINI_API_KEY: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }) }));

const OWNER = "owner-id";

/** Hogar: la alergia es de un integrante, no del titular. */
const members = [
  { likes: [], dislikes: [], restrictions: [] },
  { likes: [], dislikes: [], restrictions: ["Alergia: cacahuate"] },
];
const profile = (restrictions: string[], members_ = members, disliked: string[] = []): PrivateProfile => ({
  restrictions: mergeTastes(restrictions, members_, "restrictions"),
  dislikedIngredients: disliked,
  favoriteDishes: [],
  healthConditions: [],
});

const dish = (overrides: Partial<DishForRecipe> = {}): DishForRecipe => ({
  id: "dish-1",
  household_id: OWNER,
  name: "Licuado de plátano, avena y cacahuate",
  ingredients: [
    { name: "Leche", quantity: 1, unit: "l" },
    { name: "Plátano", quantity: 4, unit: "pieza" },
    { name: "Crema de cacahuate", quantity: 80, unit: "g" },
  ],
  recipe_steps: null,
  recipe_tips: null,
  household_size: 4,
  ...overrides,
});

function recipeDeps(loaded: DishForRecipe, owner: PrivateProfile, overrides: Partial<RecipeDeps> = {}) {
  return {
    loadDish: vi.fn(async () => loaded),
    loadBlocked: vi.fn(async () => privateBlocked(owner)),
    loadMedical: vi.fn(async () => medicalBlocked(owner)),
    consumeQuota: vi.fn(async () => ok(5)),
    generate: vi.fn(async () => ok({ steps: ["Licúa todo."], tips: ["Sirve frío."] })),
    saveSteps: vi.fn(async () => true),
    ...overrides,
  } satisfies RecipeDeps;
}

/** El mensaje no revela el ingrediente, la alergia ni a quién corresponde. */
function expectNeutralRefusal(result: { ok: boolean; error?: { code: string; message: string } }) {
  expect(result.ok).toBe(false);
  expect(result.error?.code).toBe("IA_RESTRICCION");
  expect(result.error?.message).toBe(DISH_NOT_AVAILABLE_MESSAGE);
  expect(result.error?.message.toLowerCase()).not.toMatch(/cacahuate|man[ií]|leche|lact|queso|alergi|intoleran|restricci|salud/);
}

describe("checkRecipeRequest", () => {
  it("rechaza si un ingrediente o el nombre choca; acepta un platillo compatible", () => {
    const medical = medicalBlocked(profile([]));
    expectNeutralRefusal(checkRecipeRequest({ dishName: "Licuado", householdSize: 2, ingredients: [{ name: "Crema de cacahuate", quantity: 1, unit: "g" }] }, medical));
    expectNeutralRefusal(checkRecipeRequest({ dishName: "Pollo en salsa de cacahuate", householdSize: 2, ingredients: [{ name: "Pollo", quantity: 1, unit: "kg" }] }, medical));
    expect(checkRecipeRequest({ dishName: "Tinga", householdSize: 2, ingredients: [{ name: "Pollo", quantity: 1, unit: "kg" }] }, medical)).toEqual(ok(null));
  });
});

describe("ensureRecipeSteps valida el platillo antes de Gemini", () => {
  it("un platillo aceptado con un ingrediente incompatible (alergia de un integrante) no consume cuota, no llama a Gemini ni guarda", async () => {
    const d = recipeDeps(dish(), profile([]));
    expectNeutralRefusal(await ensureRecipeSteps(OWNER, "dish-1", d));
    expect(d.consumeQuota).not.toHaveBeenCalled();
    expect(d.generate).not.toHaveBeenCalled();
    expect(d.saveSteps).not.toHaveBeenCalled();
  });

  it("tampoco devuelve una receta ya guardada si el platillo dejó de ser compatible", async () => {
    const d = recipeDeps(dish({ recipe_steps: ["Licúa todo."], recipe_tips: [] }), profile([]));
    expectNeutralRefusal(await ensureRecipeSteps(OWNER, "dish-1", d));
  });

  it("sin `loadMedical` usa todas las restricciones (lo más estricto)", async () => {
    const { loadMedical: _omit, ...rest } = recipeDeps(dish(), profile([]));
    void _omit;
    expectNeutralRefusal(await ensureRecipeSteps(OWNER, "dish-1", rest));
    expect(rest.generate).not.toHaveBeenCalled();
  });

  it("un platillo de ejemplo deslactosado SÍ se genera para intolerancia a la lactosa", async () => {
    const lactoseFree = dish({
      name: "Avena con leche deslactosada, fresas y chía",
      ingredients: [{ name: "Leche deslactosada", quantity: 1, unit: "l" }, { name: "Avena", quantity: 240, unit: "g" }],
    });
    const owner = profile(["intolerancia a la lactosa"], []);
    const d = recipeDeps(lactoseFree, owner, {
      generate: vi.fn(async () => ok({ steps: ["Calienta la leche.", "Agrega la avena."], tips: ["Sirve tibio."] })),
    });
    const result = await ensureRecipeSteps(OWNER, "dish-1", d);
    expect(result.ok).toBe(true);
    expect(d.generate).toHaveBeenCalledTimes(1);
    expect(d.saveSteps).toHaveBeenCalledWith("dish-1", ["Calienta la leche.", "Agrega la avena."], ["Sirve tibio."]);
  });

  it("el mismo platillo deslactosado NO se genera si alguien del hogar es alérgico a la leche", async () => {
    const lactoseFree = dish({
      name: "Avena con leche deslactosada, fresas y chía",
      ingredients: [{ name: "Leche deslactosada", quantity: 1, unit: "l" }, { name: "Avena", quantity: 240, unit: "g" }],
    });
    const owner = profile(["intolerancia a la lactosa"], [{ likes: [], dislikes: [], restrictions: ["alergia a la leche"] }]);
    const d = recipeDeps(lactoseFree, owner);
    expectNeutralRefusal(await ensureRecipeSteps(OWNER, "dish-1", d));
    expect(d.generate).not.toHaveBeenCalled();
  });

  it("un ingrediente que solo «no le gusta» no impide la receta de un platillo aceptado", async () => {
    const tinga = dish({ name: "Tinga", ingredients: [{ name: "Pollo", quantity: 1, unit: "kg" }, { name: "Cebolla", quantity: 2, unit: "pieza" }] });
    const d = recipeDeps(tinga, profile([], [], ["Cebolla"]), {
      generate: vi.fn(async () => ok({ steps: ["Acitrona la cebolla.", "Agrega el pollo."], tips: [] })),
    });
    const result = await ensureRecipeSteps(OWNER, "dish-1", d);
    expect(result.ok).toBe(true);
  });
});

describe("saveRecipeCore no guarda recetas incompatibles", () => {
  it("un platillo incompatible no se inserta en el recetario", async () => {
    const d = {
      ...recipeDeps(dish({ recipe_steps: ["Licúa todo."], recipe_tips: [] }), profile([])),
      loadIngredients: vi.fn(async () => []),
      findSaved: vi.fn(async () => null),
      insertSaved: vi.fn(async () => "recipe-1"),
    } satisfies SaveRecipeDeps;
    expectNeutralRefusal(await saveRecipeCore(OWNER, "dish-1", d));
    expect(d.insertSaved).not.toHaveBeenCalled();
    expect(d.generate).not.toHaveBeenCalled();
  });
});

describe("saveExploreRecipeCore (platillos de ejemplo)", () => {
  const peanutRecipe = EXPLORE_RECIPES.find((recipe) => recipe.ingredients.some((item) => item.name === "Crema de cacahuate"));
  const safeRecipe = EXPLORE_RECIPES.find((recipe) => recipe.name === "Huevo revuelto con espinaca y tortilla");

  const exploreDeps = (overrides: Partial<SaveExploreDeps> = {}) => ({
    consumeQuota: vi.fn(async () => ok(5)),
    generate: vi.fn(async () => ok({ steps: ["Bate el huevo.", "Cocina con la espinaca."], tips: ["Sirve con tortilla."] })),
    insert: vi.fn(async () => "recipe-1"),
    ...overrides,
  }) satisfies SaveExploreDeps;

  it("con un ingrediente incompatible no consume cuota, no llama al proveedor real ni guarda", async () => {
    expect(peanutRecipe).toBeDefined();
    provider.generateContent.mockReset();
    const owner = profile([]);
    const generate = vi.fn((prompt: string) => callStructured({ schema: RecipeAiSchema, prompt }));
    const d = exploreDeps({ generate });
    const recipe = peanutRecipe!;
    expectNeutralRefusal(await saveExploreRecipeCore(owner, recipe, 4, d));
    expect(d.consumeQuota).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    expect(provider.generateContent).not.toHaveBeenCalled();
    expect(d.insert).not.toHaveBeenCalled();
  });

  it("un platillo compatible se genera una vez, sin restricciones en el prompt, y se guarda", async () => {
    expect(safeRecipe).toBeDefined();
    const generate = vi.fn(async (_prompt: string) => ok({ steps: ["Bate el huevo.", "Cocina con la espinaca."], tips: ["Sirve con tortilla."] }));
    const d = exploreDeps({ generate });
    const result = await saveExploreRecipeCore(profile([]), safeRecipe!, 4, d);
    expect(result).toEqual(ok({ id: "recipe-1" }));
    expect(generate).toHaveBeenCalledTimes(1);
    expect(String(generate.mock.calls[0]?.[0]).toLowerCase()).not.toMatch(/cacahuate|man[ií]|alergi|restricci/);
    expect(d.insert).toHaveBeenCalledWith(expect.objectContaining({ name: safeRecipe!.name, steps: ["Bate el huevo.", "Cocina con la espinaca."] }));
  });
});

describe("generateScreenedRecipe también se protege solo", () => {
  it("no llama a `generate` si un ingrediente choca", async () => {
    const generate = vi.fn(async () => ok({ steps: ["x"] }));
    const result = await generateScreenedRecipe(
      generate,
      { dishName: "Licuado", householdSize: 2, ingredients: [{ name: "Maní", quantity: 10, unit: "g" }] },
      privateBlocked(profile([])),
    );
    expectNeutralRefusal(result);
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("screenRecipeToSave (sugerencia reenviada por el cliente)", () => {
  const medical = medicalBlocked(profile(["sin lácteos"], []));
  const base = { name: "Arroz con verduras", ingredients: [{ name: "Arroz", quantity: 1, unit: "kg" as const }], steps: ["Cuece el arroz."], tips: ["Sirve caliente."] };

  it("rechaza ingredientes o pasos incompatibles y quita recomendaciones incompatibles", () => {
    expectNeutralRefusal(screenRecipeToSave({ ...base, ingredients: [...base.ingredients, { name: "Queso deslactosado", quantity: 1, unit: "kg" }] }, medical));
    expectNeutralRefusal(screenRecipeToSave({ ...base, steps: ["Cuece el arroz.", "Agrega mantequilla."] }, medical));
    expect(screenRecipeToSave({ ...base, tips: ["Sirve caliente.", "Acompaña con queso."] }, medical)).toEqual(
      ok({ steps: ["Cuece el arroz."], tips: ["Sirve caliente."] }),
    );
  });
});
