import { describe, expect, it, vi } from "vitest";
import { adviseFood, type AdvisorContext } from "@/modules/foods/advisor";
import { findFood, scaleNutrition, searchFoods, toGrams } from "@/modules/foods/catalog";
import { blankMember, computeTargets, formatPortion, HouseholdMemberSchema, portionFactor } from "@/modules/household/members";
import { ensureRecipeSteps, type DishForRecipe } from "@/modules/menu/lib/ensure-recipe-steps";
import { ProfileSchema } from "@/modules/profile/schemas";
import { ok } from "@/core/result";

const ana = HouseholdMemberSchema.parse({
  id: "a", name: "Ana", sex: "mujer", age: 34, heightCm: 165, weightKg: 70, build: "media", activity: "moderada", goal: "bajar-grasa",
});

describe("computeTargets", () => {
  it("calcula calorías con Mifflin-St Jeor, actividad y objetivo", () => {
    const targets = computeTargets(ana)!;
    // BMR = 700 + 1031.25 - 170 - 161 = 1400.25; TDEE × 1.55 = 2170; −20 % ≈ 1736.
    expect(targets.bmr).toBe(1400);
    expect(targets.kcal).toBe(1735);
    expect(targets.protein_g).toBe(126);
    expect(targets.bmi).toBe(25.7);
  });

  it("limita los carbohidratos con diabetes", () => {
    const base = computeTargets({ ...ana, goal: "mantener" })!;
    const diabetes = computeTargets({ ...ana, goal: "mantener", conditions: ["diabetes"] })!;
    expect(diabetes.carbs_g * 4).toBeLessThanOrEqual(diabetes.kcal * 0.4 + 4);
    expect(diabetes.carbs_g).toBeLessThan(base.carbs_g);
  });

  it("sin edad, altura o peso no hay metas; los menores no hacen déficit", () => {
    expect(computeTargets(blankMember(0))).toBeNull();
    const kid = computeTargets({ ...ana, age: 10, heightCm: 140, weightKg: 35 })!;
    expect(kid.kcal).toBeGreaterThanOrEqual(kid.tdee - 5);
  });
});

describe("porciones", () => {
  it("redondea a ¼ entre ½ y 2", () => {
    expect(portionFactor(2600, 2000)).toBe(1.25);
    expect(portionFactor(500, 2000)).toBe(0.5);
    expect(portionFactor(9000, 2000)).toBe(2);
    expect(formatPortion(1.5)).toBe("1½ porciones");
    expect(formatPortion(0.75)).toBe("¾ porción");
  });
});

describe("ProfileSchema con integrantes", () => {
  const base = { favoriteDishes: [], dislikedIngredients: [], restrictions: [], budgetCents: "1500", householdSize: 1 };
  it("el número de personas y los padecimientos salen de los integrantes", () => {
    const data = ProfileSchema.parse({
      ...base,
      members: [{ ...ana, conditions: ["diabetes"] }, { id: "b", name: "Luis", age: "40", heightCm: "", conditions: ["hipertension"] }],
    });
    expect(data.householdSize).toBe(2);
    expect(data.healthConditions).toEqual(["diabetes", "hipertension"]);
    expect(data.members[1]?.heightCm).toBeNull();
  });

  it("rechaza medidas fuera de rango", () => {
    expect(ProfileSchema.safeParse({ ...base, members: [{ id: "x", name: "X", age: "300" }] }).success).toBe(false);
  });
});

describe("catálogo", () => {
  it("busca sin acentos ni plurales y por sinónimo", () => {
    expect(searchFoods("platano")[0]?.name).toBe("Plátano");
    expect(searchFoods("frijoles")[0]?.name).toBe("Frijol negro");
    expect(findFood("Huevos")?.name).toBe("Huevo");
    expect(searchFoods("x")).toEqual([]);
  });

  it("escala la nutrición a la cantidad", () => {
    const egg = findFood("huevo")!;
    expect(toGrams(2, "pieza", egg.pieceG)).toBe(100);
    expect(scaleNutrition(egg.per100, 200).kcal).toBe(286);
    expect(toGrams(1, "paquete")).toBeNull();
  });
});

describe("adviseFood", () => {
  const context: AdvisorContext = {
    members: [{ name: "Ana", conditions: ["diabetes"] }, { name: "Luis", conditions: [] }],
    conditions: ["diabetes"],
    restrictions: ["sin mariscos"],
    disliked: [],
  };

  it("avisa por padecimiento con el nombre de la persona y propone alternativas", () => {
    const advice = adviseFood("Refresco", findFood("refresco"), context);
    expect(advice.level).toBe("evitar");
    expect(advice.reasons[0]?.text).toContain("Ana");
    expect(advice.swaps.length).toBeGreaterThan(0);
  });

  it("modera, recomienda y respeta restricciones", () => {
    expect(adviseFood("Arroz blanco", findFood("arroz blanco"), context).level).toBe("moderar");
    expect(adviseFood("Avena", findFood("avena"), context).level).toBe("recomendado");
    expect(adviseFood("Camarón", findFood("camaron"), context).level).toBe("evitar");
  });
});

describe("ensureRecipeSteps con recomendaciones", () => {
  const dish = (overrides: Partial<DishForRecipe>): DishForRecipe => ({
    id: "d", household_id: "u", name: "Tinga", ingredients: [], recipe_steps: null, household_size: 2, ...overrides,
  });
  const deps = (loaded: DishForRecipe) => ({
    loadDish: vi.fn(async () => loaded),
    loadBlocked: vi.fn(async () => []),
    consumeQuota: vi.fn(async () => ok(5)),
    generate: vi.fn(async () => ok({ steps: ["Paso nuevo"], tips: ["- Truco"] })),
    saveSteps: vi.fn(async () => true),
  });

  it("si hay pasos pero faltan recomendaciones, las genera y conserva los pasos", async () => {
    const d = deps(dish({ recipe_steps: ["Paso guardado"], recipe_tips: null }));
    const result = await ensureRecipeSteps("u", "d", d);
    expect(d.saveSteps).toHaveBeenCalledWith("d", ["Paso guardado"], ["Truco"]);
    expect(result.ok && result.data).toMatchObject({ steps: ["Paso guardado"], tips: ["Truco"] });
  });

  it("sin la columna de recomendaciones (undefined) no regenera", async () => {
    const d = deps(dish({ recipe_steps: ["Paso guardado"] }));
    await ensureRecipeSteps("u", "d", d);
    expect(d.generate).not.toHaveBeenCalled();
  });
});

describe("gustos y restricciones por integrante", () => {
  it("el perfil combina lo del hogar con lo de cada quien y el formulario los separa", async () => {
    const { mergeTastes, householdOnly } = await import("@/modules/household/members");
    const members = [{ likes: [], dislikes: ["Hígado"], restrictions: ["sin cacahuate"] }];
    const merged = mergeTastes(["sin mariscos"], members, "restrictions");
    expect(merged).toEqual(["sin mariscos", "sin cacahuate"]);
    expect(householdOnly(merged, members, "restrictions")).toEqual(["sin mariscos"]);
  });

  it("el asesor avisa con el nombre de la persona", () => {
    const context: AdvisorContext = {
      members: [
        { name: "Ana", conditions: [], likes: ["aguacate"], dislikes: [], restrictions: ["sin mariscos"] },
        { name: "Luis", conditions: [], likes: [], dislikes: ["hígado"], restrictions: [] },
      ],
      conditions: [],
      restrictions: [],
      disliked: [],
    };
    expect(adviseFood("Camarón", findFood("camaron"), context).reasons[0]?.text).toBe("Alergia o restricción de Ana.");
    expect(adviseFood("Hígado de res", findFood("higado"), context).reasons.map((r) => r.text)).toContain("No le gusta a Luis.");
    expect(adviseFood("Aguacate", findFood("aguacate"), context).level).toBe("recomendado");
  });

  it("guarda los gustos del integrante en el esquema", () => {
    const member = HouseholdMemberSchema.parse({ id: "x", name: "Ana", likes: [" tacos ", "Tacos", ""] });
    expect(member.likes).toEqual(["tacos"]);
    expect(member.restrictions).toEqual([]);
  });
});
