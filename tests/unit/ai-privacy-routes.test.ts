import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { computeTargets } from "@/modules/household/members";
import type { AdjustContext } from "@/modules/menu/lib/adjust-context";
import type { MenuDish } from "@/modules/menu/queries";
import type { GeneratedMenu } from "@/modules/menu/schemas";
import { mexicoCityToday } from "@/core/dates";
import { ok } from "@/core/result";
import { buildMenu, ingredient } from "./fixtures/menu";
import { forbiddenTermsIn, SENSITIVE_MEMBERS, SENSITIVE_PROFILE } from "./fixtures/sensitive-profile";

/**
 * LIFE OS, Fase 0 — cada ruta que usa IA se ejecuta de punta a punta con un hogar lleno de datos
 * privados. Se captura EXACTAMENTE lo que saldría hacia Gemini (texto de cada llamada) y se
 * comprueba que no lleva nombres, salud, alergias, restricciones ni datos corporales. Después se
 * hace que la "IA" responda algo prohibido y se comprueba que el servidor lo rechaza sin decirle
 * a la IA el motivo.
 */

const USER = "11111111-1111-4111-8111-111111111111";
const DISH_ID = "22222222-2222-4222-8222-222222222222";

const state = vi.hoisted(() => ({
  sent: [] as string[],
  images: 0,
  responses: [] as unknown[],
  rpc: [] as { name: string; args: unknown }[],
  updates: [] as { table: string; values: unknown }[],
  dishRow: null as unknown,
}));

/** Proveedor simulado: guarda cada texto enviado y responde con la cola de `state.responses`. */
vi.mock("@/core/ai/client", () => ({
  getGenAI: () => ({
    models: {
      generateContent: vi.fn(async (request: { contents: { parts: { text?: string; inlineData?: unknown }[] }[] }) => {
        for (const part of request.contents.flatMap((content) => content.parts)) {
          if (part.text !== undefined) state.sent.push(part.text);
          if (part.inlineData !== undefined) state.images += 1;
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
vi.mock("@/modules/profile/queries", () => ({ getProfile: vi.fn(async () => SENSITIVE_PROFILE) }));
vi.mock("@/modules/menu/lib/menu-context", () => ({
  loadPantryStock: vi.fn(async () => PANTRY),
  loadPrices: vi.fn(async () => new Map([["cacahuate|kg", { price_cents: 9000, source: "ticket" }]])),
}));
vi.mock("@/modules/recipes/queries", () => ({
  listSavedRecipes: vi.fn(async () => [{ name: "Pollo con mole de cacahuate" }, { name: "Sopa de verduras" }]),
  findRecipeByName: vi.fn(async () => null),
}));
vi.mock("@/modules/recipes/lib/insert-recipe", () => ({ insertRecipe: vi.fn(async () => "receta-1") }));
vi.mock("@/modules/menu/lib/adjust-context", () => ({
  loadAdjustContext: vi.fn(async () => ok(adjustContext())),
  applyDishChange: vi.fn(async (_ctx: unknown, change: { name?: string }) => ok({ dish: { name: change.name }, totalCents: 0 })),
}));

/** Supabase simulado: lo mínimo que usan las rutas (lecturas encadenadas, update, upsert y rpc). */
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
  { name: "Cacahuate japonés", normalized_name: "cacahuate japones", quantity: 1, unit: "paquete" as const, expires_on: null },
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
    dish: dish(),
    menu: { id: "m", household_id: USER, user_id: USER, start_date: mexicoCityToday(), status: "activo", budget_cents: 150_000, household_size: 2, created_at: "" },
    dishes: [dish(), dish({ id: "33333333-3333-4333-8333-333333333333", name: "Camarones a la diabla" }), dish({ id: "44444444-4444-4444-8444-444444444444", name: "Sopa de fideo" })],
    profile: SENSITIVE_PROFILE,
    pantry: PANTRY,
    prices: new Map(),
    purchased: [],
    today: mexicoCityToday(),
  };
}

const post = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

/** Lo que nunca puede salir: la lista general más las metas calculadas de cada integrante. */
function leaks(): string[] {
  const kcal = SENSITIVE_MEMBERS.map(computeTargets).flatMap((target) => (target ? [new RegExp(`\\b${target.kcal}\\b`)] : []));
  return state.sent.flatMap((text) => [...forbiddenTermsIn(text), ...kcal.filter((pattern) => pattern.test(text)).map(String)]);
}

const nutrition = { kcal: 500, protein_g: 20, carbs_g: 60, fat_g: 15, fiber_g: 6 };
const safeRecipe = { steps: ["Lava el arroz.", "Fríe el arroz con jitomate.", "Cuece 20 minutos."], tips: ["Sirve con verdura.", "Guarda lo que sobre en el refri."] };

// La primera importación de una ruta carga Next.js en frío y puede pasar de 5 s.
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
  state.images = 0;
  state.responses = [];
  state.rpc = [];
  state.updates = [];
  state.dishRow = { id: DISH_ID, household_id: USER, name: "Arroz rojo", ingredients: [{ name: "Arroz", quantity: 500, unit: "g" }], recipe_steps: null, recipe_tips: null, menus: { household_size: 2 } };
});

describe("/api/ai/menu", () => {
  it("no envía datos privados y sí conserva los gustos que pueden compartirse", async () => {
    const { POST } = await import("@/app/api/ai/menu/route");
    state.responses = [buildMenu((d) => ({ ...d, ingredients: [ingredient({ from_pantry: true, normalized_name: "arroz" })] }))];
    const response = await POST(post({ startDate: mexicoCityToday() }));
    expect(response.status).toBe(200);
    expect(state.sent.length).toBeGreaterThan(0);
    expect(leaks()).toEqual([]);
    expect(state.images).toBe(0);
    expect(state.sent[0]).toContain("Pozole");
    expect(state.rpc.map((call) => call.name)).toEqual(["create_menu"]);
  });

  it("rechaza un menú con un alérgeno privado; la reparación no revela el ingrediente ni el motivo", async () => {
    const { POST } = await import("@/app/api/ai/menu/route");
    const unsafe: GeneratedMenu = buildMenu((d, day, meal) => {
      if (day === 0 && meal === "comida") return { ...d, ingredients: [ingredient({ name: "Crema de cacahuate", normalized_name: "crema de cacahuate" })] };
      if (day === 1 && meal === "cena") return { ...d, name: "Tostadas de camarón" };
      return d;
    });
    state.responses = [unsafe];
    const response = await POST(post({ startDate: mexicoCityToday() }));
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ ok: false, error: { code: "IA_RESTRICCION" } });
    expect(state.rpc).toEqual([]);
    expect(state.sent).toHaveLength(3);
    expect(state.sent[1]).toMatch(/El platillo del día 2 \(cena\) no se puede servir/);
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/sugerir-recetas", () => {
  it("no envía integrantes, metas, salud ni restricciones, y descarta las recetas prohibidas", async () => {
    const { POST } = await import("@/app/api/ai/sugerir-recetas/route");
    state.responses = [{
      recipes: [
        { name: "Pollo al cacahuate", meal: "comida", ingredients: [{ name: "Pollo", quantity: 150, unit: "g" }], steps: ["Cuece."], tips: [], nutrition },
        { name: "Arroz con verduras", meal: "comida", ingredients: [{ name: "Arroz", quantity: 80, unit: "g" }], steps: ["Cuece el arroz."], tips: ["Acompaña con galletas de cacahuate.", "Sirve caliente."], nutrition },
      ],
    }];
    const response = await POST(post({ meal: "comida" }));
    const body = await response.json();
    expect(leaks()).toEqual([]);
    expect(state.sent[0]).not.toContain("Pollo con mole de cacahuate");
    expect(body.data.recipes.map((recipe: { name: string }) => recipe.name)).toEqual(["Arroz con verduras"]);
    expect(body.data.recipes[0].tips).toEqual(["Sirve caliente."]);
  });
});

describe("/api/ai/reemplazar", () => {
  it("rechaza propuestas prohibidas con retroalimentación genérica y acepta una segura", async () => {
    const { POST } = await import("@/app/api/ai/reemplazar/route");
    const { applyDishChange } = await import("@/modules/menu/lib/adjust-context");
    const replacement = (name: string, item: string) => ({
      name, nutrition,
      ingredients: [{ name: item, normalized_name: item.toLowerCase(), quantity: 1, unit: "kg", from_pantry: false, est_unit_price_cents: 3000 }],
    });
    state.responses = [replacement("Camarones al ajillo", "Camarón"), replacement("Pollo en salsa", "Refresco"), replacement("Lentejas guisadas", "Lenteja")];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(3);
    expect(leaks()).toEqual([]);
    expect(state.sent[2]).toMatch(/no se puede usar en este hogar/);
    expect(state.sent[2]).toContain("Pollo en salsa");
    expect(vi.mocked(applyDishChange).mock.calls.at(-1)?.[1]).toMatchObject({ name: "Lentejas guisadas" });
  });

  it("si la IA insiste en algo prohibido, no se aplica nada", async () => {
    const { POST } = await import("@/app/api/ai/reemplazar/route");
    const { applyDishChange } = await import("@/modules/menu/lib/adjust-context");
    vi.mocked(applyDishChange).mockClear();
    state.responses = [{ name: "Pan de trigo", nutrition, ingredients: [{ name: "Harina de trigo", normalized_name: "harina de trigo", quantity: 1, unit: "kg", from_pantry: false, est_unit_price_cents: 3000 }] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(422);
    expect(applyDishChange).not.toHaveBeenCalled();
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/receta y receta de ejemplo", () => {
  it("la receta de un platillo no lleva integrantes ni salud, y se guardan pasos seguros", async () => {
    const { POST } = await import("@/app/api/ai/receta/route");
    state.responses = [safeRecipe];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(200);
    expect(leaks()).toEqual([]);
    expect(state.updates.at(-1)?.values).toMatchObject({ recipe_steps: safeRecipe.steps });
  });

  it("pasos con un alérgeno privado → se pide otra versión sin motivo; si insiste, no se guarda nada", async () => {
    const { POST } = await import("@/app/api/ai/receta/route");
    state.responses = [{ steps: ["Fríe el arroz.", "Espolvorea cacahuate picado."], tips: [] }];
    const response = await POST(post({ dishId: DISH_ID }));
    expect(response.status).toBe(422);
    expect(state.sent).toHaveLength(2);
    expect(state.sent[1]).toMatch(/no se puede usar/);
    expect(leaks()).toEqual([]);
    expect(state.updates).toEqual([]);
  });

  it("una recomendación prohibida se descarta y el resto se guarda", async () => {
    const { POST } = await import("@/app/api/ai/receta/route");
    state.responses = [{ steps: safeRecipe.steps, tips: ["Acompaña con pan de trigo.", "Sirve caliente."] }];
    await POST(post({ dishId: DISH_ID }));
    expect(state.updates.at(-1)?.values).toMatchObject({ recipe_tips: ["Sirve caliente."] });
  });

  it("guardar una receta de ejemplo tampoco envía datos privados", async () => {
    const { saveExploreRecipe } = await import("@/modules/recipes/library-actions");
    state.responses = [safeRecipe];
    const result = await saveExploreRecipe({ slug: "huevo-revuelto-con-nopal" });
    expect(result).toEqual({ ok: true, data: { id: "receta-1" } });
    expect(state.sent).toHaveLength(1);
    expect(leaks()).toEqual([]);
  });
});

describe("/api/ai/sustituir", () => {
  it("las estimaciones de precio y nutrición no llevan datos privados", async () => {
    const { POST } = await import("@/app/api/ai/sustituir/route");
    state.responses = [{ unit_price_cents: 4000 }, { nutrition }];
    const response = await POST(post({ dishId: DISH_ID, ingredient: "arroz", replacement: { name: "Quinoa", quantity: 300, unit: "g" } }));
    expect(response.status).toBe(200);
    expect(state.sent).toHaveLength(2);
    expect(leaks()).toEqual([]);
  });
});

describe("control: el detector reconoce lo que enviaba el código anterior", () => {
  it("las secciones antiguas de integrantes, salud y restricciones se habrían detectado", () => {
    // Texto literal que generaban memberPromptLine, healthPromptSection y menuPrompt antes de la Fase 0.
    const before = [
      "- Valentina Ruiz (mujer, 47 años, 171 cm, 83.7 kg, complexión robusta, actividad ligera, objetivo: bajar grasa): ~1650 kcal/día; padecimientos: diabetes, hipertension; alergias/restricciones: alergia al cacahuate.",
      "SALUD (padecimientos del hogar; adapta TODO el menú a ellos)\n- Diabetes: Sin azúcares añadidos. Limita: arroz blanco. Prefiere: frijol.",
      "- Alergias y restricciones: sin mariscos, alergia al cacahuate, sin gluten.\n- Prohibidos por salud: azucar, refresco, salchicha.",
      "- «Platillo 0 cena» usa «Camarón», que está prohibido: sustitúyelo.",
    ];
    for (const text of before) {
      expect(forbiddenTermsIn(text).length, text).toBeGreaterThan(0);
    }
  });
});
