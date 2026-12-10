import { describe, expect, it } from "vitest";
import { isProfileComplete, ProfileSchema } from "@/modules/profile/schemas";
import { parseMembers, selfMember } from "@/modules/household/members";
import { toProfile } from "@/modules/profile/queries";

// T095 — esquema del perfil e isProfileComplete.
const base = {
  favoriteDishes: [],
  dislikedIngredients: [],
  restrictions: [],
  budgetCents: "1500",
  householdSize: 2,
};

const messages = (input: unknown) =>
  ProfileSchema.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];

describe("ProfileSchema", () => {
  it('convierte "$1,500" en 150000 centavos', () => {
    expect(ProfileSchema.parse({ ...base, budgetCents: "$1,500" }).budgetCents).toBe(150000);
    expect(ProfileSchema.parse({ ...base, budgetCents: "1500.50" }).budgetCents).toBe(150050);
  });

  it("rechaza 0, negativos, más de $100,000 y texto no numérico, en español", () => {
    expect(messages({ ...base, budgetCents: "0" })[0]).toMatch(/presupuesto válido/);
    expect(messages({ ...base, budgetCents: "-5" })[0]).toMatch(/presupuesto válido/);
    expect(messages({ ...base, budgetCents: "abc" })[0]).toMatch(/presupuesto válido/);
    expect(messages({ ...base, budgetCents: "100000.01" })[0]).toBe("El presupuesto no puede pasar de $100,000.");
    expect(ProfileSchema.safeParse({ ...base, budgetCents: "100000" }).success).toBe(true);
  });

  it("acepta de 1 a 8 personas", () => {
    expect(ProfileSchema.safeParse({ ...base, householdSize: 1 }).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...base, householdSize: "8" }).success).toBe(true);
    expect(messages({ ...base, householdSize: 0 })[0]).toBe("Debe haber al menos 1 persona.");
    expect(messages({ ...base, householdSize: 9 })[0]).toBe("Como máximo 8 personas.");
  });

  it("recorta espacios y elimina vacíos y duplicados", () => {
    const data = ProfileSchema.parse({ ...base, restrictions: [" sin mariscos ", "Sin Mariscos", "", "sin gluten"] });
    expect(data.restrictions).toEqual(["sin mariscos", "sin gluten"]);
  });

  it("respeta los límites de 30, 50 y 30 elementos", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    expect(ProfileSchema.safeParse({ ...base, favoriteDishes: many(30) }).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...base, favoriteDishes: many(31) }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...base, dislikedIngredients: many(50) }).success).toBe(true);
    expect(ProfileSchema.safeParse({ ...base, dislikedIngredients: many(51) }).success).toBe(false);
    expect(messages({ ...base, restrictions: many(31) })[0]).toMatch(/como máximo 30/);
  });
});

describe("isProfileComplete", () => {
  it("exige presupuesto y personas", () => {
    expect(isProfileComplete({ budgetCents: 150000, householdSize: 2 })).toBe(true);
    expect(isProfileComplete({ budgetCents: null, householdSize: 2 })).toBe(false);
    expect(isProfileComplete({ budgetCents: 150000, householdSize: null })).toBe(false);
    expect(isProfileComplete(null)).toBe(false);
  });
});

describe("integrantes (LIFE OS, Fase 3)", () => {
  const base = { budgetCents: "1500", householdSize: 2, favoriteDishes: [], dislikedIngredients: [], restrictions: [] };

  it("acepta un solo integrante «Soy yo» y rechaza dos", () => {
    const one = ProfileSchema.safeParse({ ...base, members: [{ id: "a", name: "Ana", self: true }, { id: "b", name: "Leo" }] });
    expect(one.success).toBe(true);
    expect(one.data?.members.map((member) => member.self)).toEqual([true, false]);

    const two = ProfileSchema.safeParse({ ...base, members: [{ id: "a", name: "Ana", self: true }, { id: "b", name: "Leo", self: true }] });
    expect(two.success).toBe(false);
    expect(two.error?.issues[0]?.message).toBe("Solo un integrante puede ser «Soy yo».");
  });

  it("parseMembers ignora padecimientos fuera del catálogo sin descartar al integrante", () => {
    const [member] = parseMembers([{ id: "s1", self: true, name: "Ana", conditions: ["diabetes", "diabetes-2"], age: 34 }]);
    expect(member).toMatchObject({ id: "s1", self: true, conditions: ["diabetes"], age: 34 });
  });

  it("toProfile une los datos del hogar con los de los integrantes visibles", () => {
    const members = parseMembers([
      { id: "s1", self: true, name: "Ana", conditions: ["hipertension"], restrictions: ["sin cacahuate"] },
      { id: "s2", name: "Leo", conditions: ["anemia"], likes: ["tacos"] },
    ]);
    const profile = toProfile(
      { favorite_dishes: ["pozole"], disliked_ingredients: [], restrictions: ["sin cerdo"], budget_cents: 150000, household_size: 5 },
      members,
    );
    expect(profile.householdSize).toBe(2);
    expect(profile.healthConditions).toEqual(["hipertension", "anemia"]);
    expect(profile.restrictions).toEqual(["sin cerdo", "sin cacahuate"]);
    expect(profile.favoriteDishes).toEqual(["pozole", "tacos"]);
    expect(selfMember(profile.members)?.name).toBe("Ana");
  });

  it("sin integrantes visibles (p. ej., el superadministrador) no hay padecimientos", () => {
    const profile = toProfile({ favorite_dishes: [], disliked_ingredients: [], restrictions: [], budget_cents: null, household_size: 3 });
    expect(profile.members).toEqual([]);
    expect(profile.healthConditions).toEqual([]);
    expect(profile.householdSize).toBe(3);
  });
});
