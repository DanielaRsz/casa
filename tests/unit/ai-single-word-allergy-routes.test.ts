import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdjustContext } from "@/modules/menu/lib/adjust-context";
import type { MenuDish } from "@/modules/menu/queries";
import type { GeneratedMenu } from "@/modules/menu/schemas";
import type { Profile } from "@/modules/profile/schemas";
import { mexicoCityToday } from "@/core/dates";
import { ok } from "@/core/result";
import { buildMenu, ingredient } from "./fixtures/menu";
import { plainText } from "./fixtures/sensitive-profile";

/**
 * LIFE OS, Fase 0 (corrección) — hogar con alergias registradas como UNA SOLA PALABRA
 * («cacahuate», «gluten») y una frase («intolerancia a la lactosa»). Cada ruta se ejecuta de
 * punta a punta; se captura el texto EXACTO de cada solicitud al proveedor (iniciales, reintentos
 * y reparaciones) y se comprueba que no lleva las alergias, sus equivalencias ni vocabulario
 * médico. Luego la "IA" responde algo incompatible y se comprueba que no se guarda.
 */

const USER = "11111111-1111-4111-8111-111111111111";
const DISH_ID = "22222222-2222-4222-8222-222222222222";

const SINGLE_WORD_PROFILE: Profile = {
  favoriteDishes: ["Pozole", "Pollo con salsa de maní", "Flan de leche"],
  dislikedIngredients: ["Hígado", "Maní"],
  restrictions: ["cacahuate", "intolerancia a la lactosa", "Gluten"],
  budgetCents: 150_000,
  householdSize: 2,
  healthConditions: [],
  members: [],
};

/** Lo que nunca puede salir de este hogar: alergias, equivalencias y su vocabulario. */
const FORBIDDEN: RegExp[] = [
  /cacahuate/, /cacahuete/, /\bmani(es)?\b/, /lact/, /leche/, /queso/, /\bcrema\b/, /mantequilla/, /yogur/,
  /gluten/, /trigo/, /\bpan\b/, /galleta/, /espagueti/, /\bpasta\b/, /alergi/, /intoleran/, /restricci/, /prohibid/,
  /\bflan\b/, /celiac/,
];
const leaks = () => state.sent.flatMap((text) => FORBIDDEN.filter((pattern) => pattern.test(plainText(text))).map((p) => `${p} en «${text.slice(0, 80)}…»`));

const state = vi.hoisted(() => ({
  sent: [] as string[],
  responses: [] as unknown[],
  rpc: [] as { name: string; args: unknown }[],
  updates: [] as { table: string; values: unknown }[],
  dishRow: null as unknown,
  currentDishName: "Arroz rojo",
}));

vi.mock("@/core/ai/client", () => ({
  getGenAI: () => ({
    models: {
      generateContent: vi.fn(async (request: { contents: { parts: { text?: string }[] }[] }) => {
        for (const part of request.contents.flatMap((content) => content.parts)) {
          if (part.text !== undefined) state.sent.push(part.text);
        }
        const next = state.responses.length > 1 ? state.responses.shift() : state.responses[0];
        return { text: JSON.stringify(next) };
      }),
    },
  }),
}));
vi.mock("@/core/env", () => ({ serverEnv: () => ({ GEMINI_MODEL: "modelo-de-prueba", GEMINI_API_KEY: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }) }));
vi.mock("@/modules/household/scope", () => ({
  getHouseholdId: vi.fn(async () => USER),
  isOwnHousehold: vi.fn(async () => true),
  dataScope: vi.fn(async () => ({ column: "household_id", value: USER })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/ai/quota", () => ({ consumeQuota: vi.fn(async () => ok(5)), hasQuota: vi.fn(async () => ok(5)) }));
vi.mock("@/modules/profile/queries", () => ({ getProfile: vi.fn(async () => SINGLE_WORD_PROFILE) }));
vi.mock("@/modules/menu/lib/menu-context", () => ({
  loadPantryStock: vi.fn(async () => PANTRY),
  loadPrices: vi.fn(async () => new Map([
    ["mani|kg", { price_cents: 9000, source: "ticket" }],
    ["queso panela|kg", { price_cents: 12000, source: "ticket" }],
    ["arroz|kg", { price_cents: 3000, source: "ticket" }],
  ])),
}));
vi.mock("@/modules/recipes/queries", () => ({
  listSavedRecipes: vi.fn(async () => [{ name: "Galletas de cacahuate" }, { name: "Sopa de verduras" }]),
  findRecipeByName: vi.fn(async () => null),
}));
vi.mock("@/modules/recipes/lib/insert-recipe", () => ({ insertRecipe: vi.fn(async () => "receta-1") }));
vi.mock("@/modules/menu/lib/adjust-context", () => ({
  loadAdjustContext: vi.fn(async () => ok(adjustContext())),
  applyDishChange: vi.fn(async (_ctx: unknown, change: { name?: string }) => ok({ dish: { name: change.name }, totalCents: 0 })),
}));

function fakeSupabase() {
  const builder = (table: string) => {
    const chain: Record<string, unknown> = {};
    const self = () => chain;
    Object.assign(chain, {
      select: self, eq: self, not: self, order: self, limit: self,
      update: (values: unknown) => (state.updates.push({ table, values }), chain),
      upsert: async () => ({ error: null }),
      maybeSingle: async () => ({ data: table === "menu_dishes" ? state.dishRow : null, error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
    });
    return chain;
  };
  return {
    from: builder,
    rpc: async (name: string, args: unknown) => (state.rpc.push({ name, args }), { data: "menu-1", error: null }),
  };
}

vi.mock("@/modules/auth/guards", () => {
  const context = () => ({ supabase: fakeSupabase(), user: { id: USER }, account: { id: USER, email: "x", role: "user", active: true, must_change_password: false } });
  return { requireUserForApi: vi.fn(async () => ok(context())), requireUser: vi.fn(async () => context()) };
});

const PANTRY = [
  { name: "Maní salado", normalized_name: "mani salado", quantity: 1, unit: "paquete" as const, expires_on: null },
  { name: "Queso panela", normalized_name: "queso panela", quantity: 1, unit: "pieza" as const, expires_on: null },
  { name: "Arroz", normalized_name: "arroz", quantity: 2, unit: "kg" as const, expires_on: null },
];

function dish(overrides: Partial<MenuDish> = {}): MenuDish {
  return {
    id: DISH_ID, menu_id: "m", household_id: USER, user_id: USER, day_index: 0, meal: "comida", name: "Arroz rojo",
    ingredients: [{ name: "Arroz", normalized_name: "arroz", quantity: 500, unit: "g", from_pantry: true }],
    estimated_cost_cents: 0, recipe_steps: null, recipe_tips: null, is_leftover: false, leftover_from_id: null,
    cooked_at: null, nutrition: null, isDoublePortion: false, leftoverOrigin: null, ...overrides,
  };
}

function adjustContext(): AdjustContext {
  return {
    supabase: fakeSupabase() as unknown as AdjustContext["supabase"],
    userId: USER,
    dish: dish({ name: state.currentDishName }),
    menu: { id: "m", household_id: USER, user_id: USER, start_date: mexicoCityToday(), status: "activo", budget_cents: 150_000, household_size: 2, created_at: "" },
    dishes: [
      dish({ name: state.currentDishName }),
      dish({ id: "33333333-3333-4333-8333-333333333333", name: "Enchiladas con crema" }),
      dish({ id: "44444444-4444-4444-8444-444444444444", name: "Sopa de verduras" }),
    ],
    profile: SINGLE_WORD_PROFILE,
    pantry: PANTRY,
    prices: new Map(),
    purchased: [],
    today: mexicoCityToday(),
  };
}

const post = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const nutrition = { kcal: 500, protein_g: 20, carbs_g: 60, fat_g: 15, fiber_g: 6 };

beforeAll(async () => {
  await Promise.all([
    import("@/app/api/ai/menu/route"),
    import("@/app/api/ai/sugerir-recetas/route"),
    import("@/app/api/ai/reemplazar/route"),
    import("@/app/api/ai/receta/route"),
    import("@/app/api/ai/sustituir/route"),
    import("@/modules/recipes/library-actions"),
  ]);
}, 60_000);

beforeEach(() => {
  state.sent = [];
  state.responses = [];
  state.rpc = [];
  state.updates = [];
  state.currentDishName = "Arroz rojo";
  state.dishRow = { id: DISH_ID, household_id: USER, name: "Arroz rojo", ingredients: [{ name: "Arroz", quantity: 500, unit: "g" }], recipe_steps: null, recipe_tips: null, menus: { household_size: 2 } };
});

describe("/api/ai/menu con alergias de una sola palabra", () => {
  it("la solicitud inicial no lleva alergias ni equivalencias; los gustos seguros sí se envían", async () => {
    const { POST } = await import("@/app/api/ai/menu/route");
    state.responses = [buildMenu((d) => ({ ...d, ingredients: [ingredient({ from_pantry: true, normalized_name: "arroz" })] }))];
    const response = await POST(post({ startDate: mexicoCityToday() }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(1);
    expect(leaks()).toEqual([]);
    expect(state.sent[0]).toContain("Pozole");
    expect(state.sent[0]).toContain("Hígado");
    expect(state.sent[0]).toContain("- Arroz (arroz)");
    expect(state.rpc.map((call) => call.name)).toEqual(["create_menu"]);
  });

  it("un menú con maní, queso o pasta se rechaza; las reparaciones son genéricas y no se guarda nada", async () => {
    const { POST } = await import("@/app/api/ai/menu/route");
    const unsafe: GeneratedMenu = buildMenu((d, day, meal) => {
      const base = { ...d, ingredients: [ingredient({ from_pantry: true, normalized_name: "arroz" })] };
      if (day === 0 && meal === "comida") return { ...base, ingredients: [ingredient({ name: "Maní tostado", normalized_name: "mani tostado" })] };
      if (day === 1 && meal === "cena") return { ...base, name: "Enchiladas suizas con queso" };
      if (day === 2 && meal === "desayuno") return { ...base, ingredients: [ingredient({ name: "Espagueti", normalized_name: "espagueti" })] };
      return base;
    });
    state.responses = [unsafe];
    const response = await POST(post({ startDate: mexicoCityToday() }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "IA_RESTRICCION" } });
    expect(state.rpc).toEqual([]);
    expect(state.sent).toHaveLength(3);
    for (const repair of state.sent.slice(1)) {
      expect(repair).toMatch(/no se puede servir en este hogar/);
      expect(repair).not.toMatch(/Enchiladas suizas|Espagueti|Maní/);
    }
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/sugerir-recetas con alergias de una sola palabra", () => {
  it("descarta ingrediente o paso incompatible; quita recomendaciones; no bloquea «formar una pasta»", async () => {
    const { POST } = await import("@/app/api/ai/sugerir-recetas/route");
    const base = { meal: "comida", ingredients: [{ name: "Lenteja", quantity: 80, unit: "g" }], tips: [], nutrition };
    state.responses = [{
      recipes: [
        { ...base, name: "Arroz con verduras", steps: ["Cuece el arroz.", "Agrega queso rallado al final."] },
        { ...base, name: "Sopa cremosa", ingredients: [{ name: "Leche", quantity: 200, unit: "ml" }], steps: ["Hierve."] },
        {
          ...base,
          name: "Lentejas con ajo",
          steps: ["Muele el ajo con aceite hasta formar una pasta.", "Cuece las lentejas con la pasta de ajo."],
          tips: ["Sirve con pan tostado.", "Guarda lo que sobre en el refri."],
        },
      ],
    }];
    const response = await POST(post({ meal: "comida" }));
    const body = await response.json();
    expect(state.sent).toHaveLength(1);
    expect(leaks()).toEqual([]);
    expect(state.sent[0]).toContain("Sopa de verduras");
    expect(body.data.recipes.map((recipe: { name: string }) => recipe.name)).toEqual(["Lentejas con ajo"]);
    expect(body.data.recipes[0].tips).toEqual(["Guarda lo que sobre en el refri."]);
  });
});

describe("/api/ai/reemplazar con alergias de una sola palabra", () => {
  it("reintenta con un mensaje genérico que no nombra lo rechazado y aplica solo la propuesta segura", async () => {
    const { POST } = await import("@/app/api/ai/reemplazar/route");
    const { applyDishChange } = await import("@/modules/menu/lib/adjust-context");
    vi.mocked(applyDishChange).mockClear();
    const replacement = (name: string, item: string) => ({
      name, nutrition,
      ingredients: [{ name: item, normalized_name: item.toLowerCase(), quantity: 1, unit: "kg", from_pantry: false, est_unit_price_cents: 3000 }],
    });
    state.responses = [replacement("Pollo en salsa de maní", "Pollo"), replacement("Pasta Alfredo", "Espagueti"), replacement("Lentejas guisadas", "Lenteja")];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(3);
    expect(leaks()).toEqual([]);
    expect(state.sent[1]).toMatch(/no se puede usar en este hogar/);
    expect(state.sent[0]).not.toContain("Enchiladas con crema");
    expect(applyDishChange).toHaveBeenCalledTimes(1);
    expect(vi.mocked(applyDishChange).mock.calls[0]?.[1]).toMatchObject({ name: "Lentejas guisadas" });
  });

  it("si la IA insiste en algo incompatible no se aplica nada", async () => {
    const { POST } = await import("@/app/api/ai/reemplazar/route");
    const { applyDishChange } = await import("@/modules/menu/lib/adjust-context");
    vi.mocked(applyDishChange).mockClear();
    state.responses = [{ name: "Licuado", nutrition, ingredients: [{ name: "Yogur natural", normalized_name: "yogur natural", quantity: 1, unit: "l", from_pantry: false, est_unit_price_cents: 3000 }] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(422);
    expect(applyDishChange).not.toHaveBeenCalled();
    expect(leaks()).toEqual([]);
  });

  it("un platillo actual cuyo nombre delata la alergia no se nombra en la solicitud", async () => {
    const { POST } = await import("@/app/api/ai/reemplazar/route");
    state.currentDishName = "Licuado de cacahuate";
    state.responses = [{ name: "Licuado de plátano", nutrition, ingredients: [{ name: "Plátano", normalized_name: "platano", quantity: 1, unit: "kg", from_pantry: false, est_unit_price_cents: 3000 }] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(200);
    expect(state.sent[0]).toContain("reemplace al platillo actual");
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/receta y receta de ejemplo con alergias de una sola palabra", () => {
  it("pasos con maní → reintento genérico; si insiste, 422 y no se guarda nada", async () => {
    const { POST } = await import("@/app/api/ai/receta/route");
    state.responses = [{ steps: ["Fríe el arroz.", "Agrega el maní picado.", "Sirve."], tips: [] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(422);
    expect(state.sent).toHaveLength(2);
    expect(state.sent[1]).toMatch(/no se puede usar/);
    expect(leaks()).toEqual([]);
    expect(state.updates).toEqual([]);
  });

  it("se guardan «formar una pasta» y las recomendaciones seguras; las incompatibles se descartan", async () => {
    const { POST } = await import("@/app/api/ai/receta/route");
    const steps = ["Licúa jitomate y ajo hasta formar una pasta.", "Fríe el arroz.", "Agrega la pasta de jitomate y cuece 20 minutos."];
    state.responses = [{ steps, tips: ["Acompaña con queso fresco.", "Decora con cacahuate.", "Sirve caliente."] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(1);
    expect(leaks()).toEqual([]);
    expect(state.updates.at(-1)?.values).toEqual({ recipe_steps: steps, recipe_tips: ["Sirve caliente."] });
  });

  it("guardar una receta de ejemplo no envía las alergias", async () => {
    const { saveExploreRecipe } = await import("@/modules/recipes/library-actions");
    state.responses = [{ steps: ["Pica el nopal.", "Bate el huevo.", "Cocina todo junto."], tips: ["Sirve caliente."] }];
    const result = await saveExploreRecipe({ slug: "huevo-revuelto-con-nopal" });
    expect(result).toEqual({ ok: true, data: { id: "receta-1" } });
    expect(state.sent).toHaveLength(1);
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/sustituir con alergias de una sola palabra", () => {
  it("un sustituto incompatible («Queso») se rechaza sin llamar al proveedor", async () => {
    const { POST } = await import("@/app/api/ai/sustituir/route");
    const response = await POST(post({ dishId: DISH_ID, ingredient: "arroz", replacement: { name: "Queso", quantity: 300, unit: "g" } }));
    expect(response.status).toBe(422);
    expect(state.sent).toEqual([]);
  });

  it("las estimaciones de un sustituto seguro no llevan alergias", async () => {
    const { POST } = await import("@/app/api/ai/sustituir/route");
    state.responses = [{ unit_price_cents: 4000 }, { nutrition }];
    const response = await POST(post({ dishId: DISH_ID, ingredient: "arroz", replacement: { name: "Quinoa", quantity: 300, unit: "g" } }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(2);
    expect(leaks()).toEqual([]);
  });
});
