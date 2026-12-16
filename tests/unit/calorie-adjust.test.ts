import { describe, expect, it } from "vitest";
import { blankMember, computeTargets, HouseholdMemberSchema, KCAL_HARD_MIN, type HouseholdMember } from "@/modules/household/members";

// Ajuste manual de calorías (Body Architect, 2026-12-10): docs/lifeos/ajuste-calorias.md
const adult = (patch: Partial<HouseholdMember> = {}): HouseholdMember => ({
  ...blankMember(0),
  sex: "mujer", age: 34, heightCm: 165, weightKg: 70, activity: "moderada", goal: "mantener",
  ...patch,
});
const levels = (member: HouseholdMember) => computeTargets(member)!.warnings.map((warning) => warning.level);
const texts = (member: HouseholdMember) => computeTargets(member)!.warnings.map((warning) => warning.text).join(" | ");

describe("ajuste manual de calorías", () => {
  it("sin ajuste se conserva el cálculo automático según el objetivo", () => {
    const targets = computeTargets(adult({ goal: "bajar-grasa" }))!;
    expect(targets.manual).toBe(false);
    expect(targets.kcal).toBe(targets.autoKcal);
    expect(targets.balance).toBeLessThan(0);
    expect(targets.warnings).toEqual([]);
  });

  it("con ajuste la meta es el gasto más el ajuste, y calcula el cambio semanal", () => {
    const targets = computeTargets(adult({ kcalAdjust: -500 }))!;
    expect(targets.manual).toBe(true);
    expect(Math.abs(targets.kcal - (targets.tdee - 500))).toBeLessThanOrEqual(3);
    expect(targets.weeklyKg).toBeCloseTo(-0.45, 1);
  });

  it("nunca baja del mínimo absoluto y lo avisa", () => {
    const targets = computeTargets(adult({ weightKg: 50, heightCm: 150, activity: "sedentaria", kcalAdjust: -1500 }))!;
    expect(targets.kcal).toBe(KCAL_HARD_MIN);
    expect(texts(adult({ weightKg: 50, heightCm: 150, activity: "sedentaria", kcalAdjust: -1500 }))).toMatch(/1,000 kcal/);
  });

  it("avisa cuando el ajuste contradice el objetivo", () => {
    expect(texts(adult({ goal: "bajar-grasa", kcalAdjust: 300 }))).toMatch(/Contradice tu objetivo: con superávit/);
    expect(texts(adult({ goal: "subir-musculo", kcalAdjust: -300 }))).toMatch(/Contradice tu objetivo: con déficit/);
    expect(texts(adult({ goal: "mantener", kcalAdjust: 400 }))).toMatch(/Tu objetivo es mantener/);
    expect(levels(adult({ goal: "bajar-grasa", kcalAdjust: 300 }))[0]).toBe("alto");
  });

  it("avisa del super-déficit, del ritmo excesivo y de comer por debajo del basal", () => {
    const all = texts(adult({ goal: "bajar-grasa", kcalAdjust: -1200 }));
    expect(all).toMatch(/Super-déficit/);
    expect(all).toMatch(/más del 1 % de tu peso/);
    expect(all).toMatch(/gasto basal/);
  });

  it("avisa del superávit alto y de combinaciones con IMC y padecimientos", () => {
    expect(texts(adult({ goal: "subir-musculo", kcalAdjust: 800 }))).toMatch(/Superávit alto/);
    expect(texts(adult({ weightKg: 48, goal: "bajar-grasa", kcalAdjust: -300 }))).toMatch(/bajo peso/);
    expect(texts(adult({ goal: "bajar-grasa", conditions: ["diabetes"], kcalAdjust: -700 }))).toMatch(/hipoglucemias/);
  });

  it("un déficit razonable alineado con el objetivo no genera avisos", () => {
    expect(computeTargets(adult({ goal: "bajar-grasa", kcalAdjust: -400 }))!.warnings).toEqual([]);
    expect(computeTargets(adult({ goal: "subir-musculo", kcalAdjust: 300 }))!.warnings).toEqual([]);
  });

  it("en menores no se aplica el ajuste manual", () => {
    const child = adult({ age: 12, heightCm: 150, weightKg: 40, kcalAdjust: -500 });
    const targets = computeTargets(child)!;
    expect(targets.manual).toBe(false);
    expect(targets.kcal).toBe(targets.autoKcal);
    expect(targets.warnings.map((warning) => warning.level)).toEqual(["info"]);
  });

  it("el esquema valida el rango y acepta vacío (automático)", () => {
    expect(HouseholdMemberSchema.safeParse({ id: "m1", name: "Ana", kcalAdjust: 2000 }).success).toBe(false);
    expect(HouseholdMemberSchema.safeParse({ id: "m1", name: "Ana", kcalAdjust: 12.5 }).success).toBe(false);
    expect(HouseholdMemberSchema.parse({ id: "m1", name: "Ana" }).kcalAdjust).toBeNull();
    expect(HouseholdMemberSchema.parse({ id: "m1", name: "Ana", kcalAdjust: -750 }).kcalAdjust).toBe(-750);
  });
});
