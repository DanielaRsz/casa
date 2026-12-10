import { describe, expect, it } from "vitest";
import { CONDITION_RULES, HEALTH_CONDITIONS, parseConditions } from "@/modules/health/conditions";
import { dayHealthWarnings, dishHealthWarnings, mergeTargets } from "@/modules/health/guidance";
import { expandRestrictions, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { validateMenu } from "@/modules/menu/lib/validate-menu";
import { previewSampleMenu } from "@/modules/menu/samples/build";
import { findSampleMenu } from "@/modules/menu/samples/data";
import { ProfileSchema } from "@/modules/profile/schemas";
import { menuPrompt } from "@/core/ai/prompts/menu";
import { buildMenu, ingredient } from "./fixtures/menu";

const TODAY = "2026-12-08";
const nutrition = (carbs_g: number, fat_g: number, fiber_g = 5, protein_g = 20) => ({ kcal: 500, protein_g, carbs_g, fat_g, fiber_g });

describe("padecimientos de salud", () => {
  it("cada padecimiento tiene etiqueta, resumen, alimentos recomendados y consejos", () => {
    for (const condition of HEALTH_CONDITIONS) {
      const rule = CONDITION_RULES[condition];
      expect(rule.label).not.toBe("");
      expect(rule.prefer.length).toBeGreaterThan(0);
      expect(rule.tips.length).toBeGreaterThan(0);
    }
  });

  it("los prohibidos por salud se suman a las restricciones", () => {
    const blocked = expandRestrictions([], [], ["diabetes", "colon-irritable"]);
    expect(violatesRestrictions("Azúcar morena", blocked)).toBe(true);
    expect(violatesRestrictions("Refresco de cola", blocked)).toBe(true);
    expect(violatesRestrictions("Cebolla blanca", blocked)).toBe(true);
    expect(violatesRestrictions("Cebollín", blocked)).toBe(false);
    expect(violatesRestrictions("Jugo de limón", blocked)).toBe(false);
    expect(violatesRestrictions("Jamón de pavo", expandRestrictions([], [], ["hipertension"]))).toBe(true);
    expect(violatesRestrictions("Chile serrano", expandRestrictions([], [], ["gastritis-reflujo"]))).toBe(true);
  });

  it("la validación del menú marca RN3 por un padecimiento", () => {
    const menu = buildMenu((dish, day, meal) =>
      day === 0 && meal === "desayuno" ? { ...dish, ingredients: [ingredient({ name: "Pan dulce", normalized_name: "pan dulce" })] } : dish,
    );
    const base = { menu, pantry: [], shopping: { totalCents: 0 }, startDate: TODAY, today: TODAY };
    const profile = { restrictions: [], dislikedIngredients: [], budgetCents: 100_000 };
    expect(validateMenu({ ...base, profile }).some((v) => v.rule === "RN3")).toBe(false);
    expect(validateMenu({ ...base, profile: { ...profile, healthConditions: ["diabetes"] } }).some((v) => v.rule === "RN3")).toBe(true);
  });

  it("combina las metas con la más estricta", () => {
    expect(mergeTargets([])).toEqual({});
    expect(mergeTargets(["diabetes", "colesterol-alto", "anemia"])).toEqual({
      maxCarbsPerDish: 60, maxFatPerDish: 25, minFiberPerDay: 25, minProteinPerDay: 60,
    });
  });

  it("avisa de platillos y días fuera de la meta", () => {
    const targets = mergeTargets(["diabetes", "colesterol-alto"]);
    expect(dishHealthWarnings(nutrition(80, 30), targets).map((w) => w.label)).toEqual(["Alto en carbohidratos", "Alto en grasa"]);
    expect(dishHealthWarnings(nutrition(50, 10), targets)).toEqual([]);
    expect(dishHealthWarnings(null, targets)).toEqual([]);
    expect(dayHealthWarnings(nutrition(150, 40, 18), targets).map((w) => w.label)).toEqual(["Poca fibra"]);
    expect(dayHealthWarnings(nutrition(150, 40, 30), targets)).toEqual([]);
  });

  // Fase 0 (privacidad): antes el prompt llevaba padecimientos, prohibidos y metas; ahora el
  // constructor ni siquiera los acepta y el servidor valida con ellos (ver ai-privacy-*.test.ts).
  it("el prompt del menú no menciona padecimientos, prohibidos por salud ni metas", () => {
    const prompt = menuPrompt({
      startDate: TODAY, today: TODAY, householdSize: 2, budgetCents: 150_000, favoriteDishes: [], dislikedIngredients: [],
      pantry: [], prices: [],
    });
    expect(prompt).not.toMatch(/diabetes|hipotiroidismo|prohibidos por salud|carbohidratos por platillo|padecimiento|alergia/i);
  });

  it("el perfil acepta padecimientos conocidos y rechaza los desconocidos", () => {
    const base = { favoriteDishes: [], dislikedIngredients: [], restrictions: [], budgetCents: "1500", householdSize: 2 };
    const parsed = ProfileSchema.safeParse({ ...base, healthConditions: ["diabetes", "diabetes", "anemia"] });
    expect(parsed.success && parsed.data.healthConditions).toEqual(["diabetes", "anemia"]);
    expect(ProfileSchema.safeParse({ ...base, healthConditions: ["gripa"] }).success).toBe(false);
    expect(ProfileSchema.safeParse(base).success && ProfileSchema.parse(base).healthConditions).toEqual([]);
    expect(parseConditions(["hipotiroidismo", "otra", null as unknown as string])).toEqual(["hipotiroidismo"]);
  });

  it("el menú de digestión ligera sirve para colitis, gastritis y diabetes; el económico no para colitis", () => {
    const context = (healthConditions: typeof HEALTH_CONDITIONS[number][]) => ({
      profile: { restrictions: [], dislikedIngredients: [], favoriteDishes: [], budgetCents: 500_000, householdSize: 1, healthConditions },
      pantry: [],
      prices: new Map(),
    });
    const digestion = previewSampleMenu(findSampleMenu("digestion-ligera")!, context(["colon-irritable", "gastritis-reflujo", "diabetes"]), TODAY, TODAY);
    expect(digestion.conflicts).toEqual([]);
    const economico = previewSampleMenu(findSampleMenu("economico")!, context(["colon-irritable"]), TODAY, TODAY);
    expect(economico.conflicts).toContain("Cebolla");
  });
});
