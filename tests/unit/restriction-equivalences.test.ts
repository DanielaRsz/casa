import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { expandRestrictions, restrictionFoods, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { generateScreenedRecipe, RECIPE_RETRY_FEEDBACK } from "@/modules/menu/lib/safe-recipe";
import { isTextSafe } from "@/modules/menu/lib/text-safety";
import { validateMenu } from "@/modules/menu/lib/validate-menu";
import { aiPrivacyContext, aiSafeTastes, medicalBlocked } from "@/modules/profile/ai-context";
import { screenSuggestions } from "@/modules/recipes/lib/screen-suggestions";
import { findPrivacyLeaks } from "@/core/ai/privacy";
import { buildRepairPrompt, menuPrompt } from "@/core/ai/prompts/menu";
import { recipePrompt } from "@/core/ai/prompts/receta";
import { suggestRecipesPrompt } from "@/core/ai/prompts/sugerencias";
import { estimatePricePrompt, nutritionPrompt, replaceDishPrompt } from "@/core/ai/prompts/ajuste";
import { ok } from "@/core/result";
import type { HealthCondition } from "@/modules/health/conditions";
import { buildMenu } from "./fixtures/menu";

// LIFE OS, Fase 0 (corrección): alergias de una sola palabra, equivalencias, falsos positivos y
// guardia de instrucciones hacia el proveedor.

const provider = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("@/core/ai/client", () => ({ getGenAI: () => ({ models: { generateContent: provider.generateContent } }) }));
vi.mock("@/core/env", () => ({ serverEnv: () => ({ GEMINI_MODEL: "modelo-de-prueba", GEMINI_API_KEY: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }) }));

const { callStructured } = await import("@/core/ai/call-structured");

const blockedBy = (...restrictions: string[]) => expandRestrictions(restrictions, []);
const profileWith = (restrictions: string[], dislikedIngredients: string[] = [], favoriteDishes: string[] = []) => ({
  restrictions, dislikedIngredients, favoriteDishes, healthConditions: [], members: [],
});

describe("alergia registrada como una sola palabra o como frase", () => {
  it.each([
    "cacahuate",
    "Cacahuates",
    "CACAHUATE",
    "alergia al cacahuate",
    "Alergia: cacahuate",
    "alergia: cacahuates",
    "Soy alérgico al cacahuate",
    "sin cacahuate",
    "No puede comer cacahuate",
    "maní",
    "alergia al maní",
  ])("«%s» bloquea el cacahuate y el maní", (restriction) => {
    const blocked = blockedBy(restriction);
    for (const food of ["Cacahuate", "Cacahuates japoneses", "Crema de cacahuate", "Maní tostado", "maní salado"]) {
      expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(true);
    }
  });

  it.each(["intolerancia a la lactosa", "Intolerante a la lactosa", "sin lácteos", "lácteos", "lactosa", "alergia: leche", "leche"])(
    "«%s» bloquea leche y sus derivados",
    (restriction) => {
      const blocked = blockedBy(restriction);
      for (const food of ["Leche entera", "Queso fresco", "Crema", "Mantequilla", "Yogur natural", "Queso panela"]) {
        expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(true);
      }
    },
  );

  it("varias restricciones en un mismo registro («cacahuate y nuez», «huevo, soya»)", () => {
    const blocked = blockedBy("cacahuate y nuez", "huevo, soya");
    for (const food of ["Maní", "Nuez pecana", "Huevo", "Mayonesa", "Tofu", "Salsa de soya"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(true);
    }
  });

  it("una restricción desconocida de una palabra bloquea ese alimento", () => {
    expect(violatesRestrictions("Kiwi en rodajas", blockedBy("kiwi"))).toBe(true);
    expect(violatesRestrictions("Kiwi en rodajas", blockedBy("Alergia: kiwis"))).toBe(true);
  });
});

describe("equivalencias acotadas (sin interpretar como alergia lo que no está registrado)", () => {
  it("gluten bloquea trigo, cebada y centeno; trigo bloquea productos de trigo pero no cebada", () => {
    const gluten = blockedBy("gluten");
    for (const food of ["Harina de trigo", "Pan", "Espagueti", "Cebada perla", "Centeno", "Cerveza"]) {
      expect(violatesRestrictions(food, gluten), food).toBe(true);
    }
    const trigo = blockedBy("alergia al trigo");
    for (const food of ["Harina de trigo", "Pan", "Pasta corta", "Galletas", "Tortilla de harina"]) {
      expect(violatesRestrictions(food, trigo), food).toBe(true);
    }
    expect(violatesRestrictions("Cebada perla", trigo)).toBe(false);
  });

  it("cacahuate no bloquea nueces ni almendras; nuez no bloquea cacahuate", () => {
    expect(violatesRestrictions("Nuez", blockedBy("cacahuate"))).toBe(false);
    expect(violatesRestrictions("Almendra", blockedBy("cacahuate"))).toBe(false);
    expect(violatesRestrictions("Cacahuate", blockedBy("nuez"))).toBe(false);
  });

  it("lactosa no bloquea huevo; gluten no bloquea maíz ni arroz", () => {
    expect(violatesRestrictions("Huevo", blockedBy("intolerancia a la lactosa"))).toBe(false);
    for (const food of ["Tortilla de maíz", "Arroz", "Harina de maíz"]) {
      expect(violatesRestrictions(food, blockedBy("gluten")), food).toBe(false);
    }
  });

  it("un rechazo («no le gusta») no se expande con equivalencias", () => {
    const blocked = expandRestrictions([], ["maní"]);
    expect(violatesRestrictions("Maní", blocked)).toBe(true);
    expect(violatesRestrictions("Cacahuate", blocked)).toBe(false);
  });

  it("restrictionFoods devuelve el alimento, no la frase con «alergia»", () => {
    expect(restrictionFoods("Alergia: cacahuate")).toEqual(expect.arrayContaining(["cacahuate", "mani"]));
    expect(restrictionFoods("Alergia: cacahuate").some((food) => food.includes("alergia"))).toBe(false);
  });
});

describe("validación del texto de la IA (nombre, ingredientes, pasos y recomendaciones)", () => {
  const blocked = blockedBy("cacahuate", "intolerancia a la lactosa", "gluten");

  it("ingrediente prohibido dentro del nombre de un platillo", () => {
    expect(isTextSafe("Pollo en salsa de maní", blocked)).toBe(false);
    expect(isTextSafe("Enchiladas suizas con queso", blocked)).toBe(false);
    const menu = buildMenu((d, day, meal) => (day === 0 && meal === "comida" ? { ...d, name: "Pollo al maní" } : d));
    const violations = validateMenu({
      menu, pantry: [], profile: { restrictions: ["cacahuate"], dislikedIngredients: [], budgetCents: 10_000_000 },
      shopping: { totalCents: 0 }, startDate: "2026-12-10", today: "2026-12-09",
    });
    expect(violations).toContainEqual(expect.objectContaining({ rule: "RN3", dish: "Pollo al maní", byName: true }));
  });

  it("ingrediente prohibido dentro de los pasos y de las recomendaciones (sugerencias)", () => {
    const base = { meal: "comida" as const, ingredients: [{ name: "Arroz", quantity: 80, unit: "g" as const }], nutrition: { kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: 1 } };
    const screened = screenSuggestions(
      [
        { ...base, name: "Arroz A", steps: ["Cuece el arroz.", "Espolvorea maní picado."], tips: [] },
        { ...base, name: "Arroz B", steps: ["Cuece el arroz."], tips: ["Sirve con queso rallado.", "Guárdalo en el refri."] },
      ],
      blocked,
    );
    expect(screened.map((recipe) => recipe.name)).toEqual(["Arroz B"]);
    expect(screened[0]?.tips).toEqual(["Guárdalo en el refri."]);
  });

  it("receta: pasos prohibidos → reintento genérico; si persiste, nada se devuelve para guardar", async () => {
    const prompts: string[] = [];
    const generate = vi.fn(async (prompt: string) => {
      prompts.push(prompt);
      return ok({ steps: ["Fríe el arroz.", "Agrega cacahuates."], tips: [] });
    });
    const result = await generateScreenedRecipe(generate, { dishName: "Arroz frito", householdSize: 2, ingredients: [{ name: "Arroz", quantity: 1, unit: "kg" }] }, blocked);
    expect(result).toMatchObject({ ok: false, error: { code: "IA_RESTRICCION" } });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain(RECIPE_RETRY_FEEDBACK);
    for (const prompt of prompts) {
      expect(prompt.toLowerCase()).not.toMatch(/cacahuate|man[ií]|lact|gluten|alergi|restricci/);
    }
  });

  it("receta: una recomendación prohibida se descarta y los pasos seguros se conservan", async () => {
    const generate = async () => ok({ steps: ["Fríe el arroz.", "Sirve."], tips: ["Acompaña con pan tostado.", "Decora con maní.", "Sirve caliente."] });
    const result = await generateScreenedRecipe(generate, { dishName: "Arroz", householdSize: 2, ingredients: [{ name: "Arroz", quantity: 1, unit: "kg" }] }, blocked);
    expect(result).toEqual({ ok: true, data: { steps: ["Fríe el arroz.", "Sirve."], tips: ["Sirve caliente."] } });
  });
});

describe("falsos positivos: expresiones de cocina inocentes", () => {
  const gluten = blockedBy("sin gluten");
  const dairy = blockedBy("sin lácteos");

  it.each([
    "Licúa el ajo con aceite hasta formar una pasta.",
    "Muele los chiles hasta obtener una pasta homogénea.",
    "Machaca el aguacate hasta que se forme una pasta.",
    "Unta la pasta de ajo sobre el pollo.",
    "Agrega dos cucharadas de pasta de tomate.",
  ])("«%s» no se bloquea por gluten", (text) => {
    expect(isTextSafe(text, gluten)).toBe(true);
  });

  it.each(["Agrega leche de coco.", "Sazona con pimienta molida.", "Bate hasta obtener punto de crema."])(
    "«%s» no se bloquea por lácteos ni por vegetariano",
    (text) => {
      expect(isTextSafe(text, dairy)).toBe(true);
      expect(isTextSafe(text, blockedBy("vegetariano"))).toBe(true);
    },
  );

  it("la protección no se reduce: la pasta como alimento sigue bloqueada", () => {
    for (const text of [
      "Cuece la pasta 10 minutos.",
      "Sirve con una pasta corta.",
      "Haz una pasta con salsa de tomate.",
      "Forma una pasta con el ajo y luego cuece la pasta.",
      "Pasta",
      "Sopa de pasta",
    ]) {
      expect(isTextSafe(text, gluten), text).toBe(false);
    }
    expect(isTextSafe("Agrega leche de coco y leche entera.", dairy)).toBe(false);
    expect(isTextSafe("Haz una pasta de ajo con mantequilla.", dairy)).toBe(false);
    expect(isTextSafe("Pasta de cacahuate", blockedBy("cacahuate"))).toBe(false);
    expect(isTextSafe("Crema de cacahuate", blockedBy("cacahuate"))).toBe(false);
    expect(isTextSafe("Carne molida", blockedBy("vegetariano"))).toBe(false);
  });

  it("compara palabras completas, no fragmentos ni signos", () => {
    expect(violatesRestrictions("Papaya", blockedBy("sin gluten"))).toBe(false);
    expect(violatesRestrictions("Mandarina", blockedBy("maní"))).toBe(false);
    expect(violatesRestrictions("pan,", blockedBy("sin gluten"))).toBe(true);
  });
});

describe("guardia: ninguna alergia sale hacia el proveedor como instrucción", () => {
  const profile = profileWith(["cacahuate", "intolerancia a la lactosa", "gluten"]);
  const privacy = aiPrivacyContext(profile);

  it.each([
    "Haz el menú sin cacahuate.",
    "Evita el maní en todas las recetas.",
    "No uses queso ni crema.",
    "Nada de leche.",
    "Recetas libres de trigo, por favor.",
    "Evita: maní",
    "Avoid peanuts? no: avoid cacahuate",
  ])("detecta «%s»", (text) => {
    expect(findPrivacyLeaks(text, privacy).map((leak) => leak.category)).toContain("instruccion");
  });

  it("no marca un alimento sin instrucción ni excepciones («salvo»)", () => {
    expect(findPrivacyLeaks("Escribe la receta de «Arroz rojo». No agregues otros salvo sal, agua o aceite.", privacy)).toEqual([]);
    expect(findPrivacyLeaks("Licúa hasta formar una pasta sin grumos.", privacy)).toEqual([]);
  });

  it("los textos fijos de todos los prompts y reparaciones pasan la guardia de un hogar con muchas restricciones", () => {
    const conditions: HealthCondition[] = ["hipertension", "diabetes"];
    const heavyPrivacy = aiPrivacyContext({ ...profileWith(["cacahuate", "lactosa", "gluten", "huevo", "vegano", "soya", "sal", "aceite"]), healthConditions: conditions });
    const texts = [
      menuPrompt({ startDate: "2026-12-10", today: "2026-12-09", householdSize: 2, budgetCents: 150_000, favoriteDishes: [], dislikedIngredients: [], pantry: [], prices: [] }),
      buildRepairPrompt([{ rule: "RN3", dish: "Platillo", ingredient: "x" }, { rule: "RN2", overBudgetCents: 100 }]),
      recipePrompt({ dishName: "Arroz rojo", householdSize: 2, ingredients: [{ name: "Arroz", quantity: 1, unit: "kg" }] }),
      `${recipePrompt({ dishName: "Arroz rojo", householdSize: 2, ingredients: [] })}\n\n${RECIPE_RETRY_FEEDBACK}`,
      suggestRecipesPrompt({ meal: null, perServing: { kcal: 600, protein_g: 25, fiber_g: 8 }, dislikes: [], pantry: [], avoidNames: [] }),
      replaceDishPrompt({ currentName: null, meal: "comida", householdSize: 2, otherDishes: [], pantry: [], dislikes: [], availableCents: 1000, feedback: "tu propuesta no se puede usar en este hogar." }),
      estimatePricePrompt("Arroz", "kg"),
      nutritionPrompt("Arroz rojo", 2, ["1 kg de Arroz"]),
    ];
    for (const text of texts) {
      expect(findPrivacyLeaks(text, heavyPrivacy), text.slice(0, 60)).toEqual([]);
    }
  });

  it("los gustos que delatan una alergia (por equivalencia) no se comparten", () => {
    const tastes = aiSafeTastes(profileWith(["cacahuate", "lactosa"], ["Maní", "Hígado", "Queso"], ["Pozole", "Pollo con maní", "Flan de leche"]));
    expect(tastes).toEqual({ favorites: ["Pozole"], dislikes: ["Hígado"] });
  });

  it("medicalBlocked incluye las equivalencias de una alergia de una palabra", () => {
    expect(medicalBlocked(profileWith(["cacahuate"]))).toEqual(expect.arrayContaining(["cacahuate", "mani"]));
  });
});

describe("callStructured revisa la solicitud inicial y cada reintento", () => {
  const Schema = z.object({ ok: z.boolean() });
  const privacy = aiPrivacyContext(profileWith(["cacahuate", "lactosa"]));

  beforeEach(() => {
    provider.generateContent.mockReset();
  });

  it("una instrucción con una alergia de una sola palabra no llega al proveedor", async () => {
    const result = await callStructured({ schema: Schema, prompt: "Propón una cena. Evita el maní.", privacy });
    expect(result).toMatchObject({ ok: false, error: { code: "PRIVACIDAD_IA" } });
    expect(provider.generateContent).not.toHaveBeenCalled();
  });

  it("el reintento por esquema inválido lleva solo el prompt y un error de formato, sin datos privados", async () => {
    provider.generateContent.mockResolvedValueOnce({ text: JSON.stringify({ ok: "no" }) }).mockResolvedValueOnce({ text: JSON.stringify({ ok: true }) });
    const prompt = "Escribe la receta de «Arroz rojo».";
    const result = await callStructured({ schema: Schema, prompt, privacy });
    expect(result).toEqual({ ok: true, data: { ok: true } });
    const sent = provider.generateContent.mock.calls.map(([request]) => request.contents[0].parts[0].text as string);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toBe(prompt);
    expect(sent[1]?.startsWith(`${prompt}\n\nTu respuesta anterior no cumplió el esquema JSON`)).toBe(true);
    for (const text of sent) {
      expect(text.toLowerCase()).not.toMatch(/cacahuate|man[ií]|lact|leche|alergi|restricci|intoleran/);
      expect(findPrivacyLeaks(text, privacy)).toEqual([]);
    }
  });

  it("el error PRIVACIDAD_IA no incluye el término detectado", async () => {
    const result = await callStructured({ schema: Schema, prompt: "Sin cacahuate, por favor.", privacy });
    expect(JSON.stringify(result).toLowerCase()).not.toMatch(/cacahuate|man[ií]/);
  });
});
