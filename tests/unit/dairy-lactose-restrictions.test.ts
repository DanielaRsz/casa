import { describe, expect, it } from "vitest";
import { expandRestrictions, restrictionFoods, violatesRestrictions } from "@/modules/menu/lib/restrictions";
import { isTextSafe } from "@/modules/menu/lib/text-safety";
import { SAMPLE_MENUS } from "@/modules/menu/samples/data";
import { MEALS } from "@/modules/menu/schemas";
import { aiPrivacyContext } from "@/modules/profile/ai-context";
import { findPrivacyLeaks } from "@/core/ai/privacy";

// LIFE OS, Fase 0 (cierre): alergia a la leche, intolerancia a la lactosa y dieta sin lácteos son
// reglas distintas (docs/lifeos/equivalencias-alimentarias.md).

const blockedBy = (...restrictions: string[]) => expandRestrictions(restrictions, []);

const INTOLERANCE = ["intolerancia a la lactosa", "Intolerante a la lactosa", "lactosa", "sin lactosa", "Dieta libre de lactosa"];
const MILK_ALLERGY = ["alergia a la leche", "Alergia: leche", "leche", "alergia a la proteína de la leche", "APLV", "alergia a la lactosa"];
const DAIRY_FREE = ["sin lácteos", "lácteos", "dieta sin lácteos", "sin productos lácteos", "vegano"];

/** Lácteos declarados sin lactosa. */
const LACTOSE_FREE = [
  "Leche deslactosada",
  "Yogur deslactosado",
  "Queso panela deslactosado",
  "Yogur griego sin lactosa",
  "Leche libre de lactosa",
  "Leche 0% lactosa",
  "Crema sin lactosa",
  "Leche entera deslactosada",
];
/** Lácteos con lactosa o sin composición conocida: la validación es conservadora. */
const WITH_OR_UNKNOWN_LACTOSE = [
  "Leche", "Leche entera", "Queso", "Queso fresco", "Crema", "Mantequilla", "Yogur natural", "Requesón",
  "Leche condensada", "Suero de leche", "Leche baja en lactosa", "Lactosa",
];

describe("intolerancia a la lactosa", () => {
  it.each(INTOLERANCE)("«%s» NO bloquea los lácteos declarados sin lactosa", (restriction) => {
    const blocked = blockedBy(restriction);
    for (const food of LACTOSE_FREE) {
      expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(false);
    }
  });

  it.each(INTOLERANCE)("«%s» sigue bloqueando lo que tiene lactosa o no se sabe si la tiene", (restriction) => {
    const blocked = blockedBy(restriction);
    for (const food of WITH_OR_UNKNOWN_LACTOSE) {
      expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(true);
    }
  });

  it("el calificativo solo cubre al lácteo al que acompaña", () => {
    const blocked = blockedBy("intolerancia a la lactosa");
    expect(violatesRestrictions("Leche y queso deslactosado", blocked)).toBe(true);
    expect(violatesRestrictions("Queso deslactosado con crema", blocked)).toBe(true);
    expect(violatesRestrictions("Agrega la leche deslactosada y después el queso.", blocked)).toBe(true);
    expect(violatesRestrictions("Agrega la leche deslactosada y después el queso deslactosado.", blocked)).toBe(false);
  });

  it("no bloquea las proteínas de la leche sin lactosa (eso es de la alergia)", () => {
    expect(violatesRestrictions("Caseinato de sodio", blockedBy("intolerancia a la lactosa"))).toBe(false);
  });

  it("«sin lactosa» como instrucción hacia la IA sigue detectándose (privacidad)", () => {
    const privacy = aiPrivacyContext({ restrictions: ["lactosa"], dislikedIngredients: [], favoriteDishes: [] });
    expect(findPrivacyLeaks("Haz la receta sin lactosa.", privacy).map((leak) => leak.category)).toContain("instruccion");
    expect(findPrivacyLeaks("Usa leche deslactosada y avena.", privacy)).toEqual([]);
  });
});

describe("alergia a la leche", () => {
  it.each(MILK_ALLERGY)("«%s» bloquea todos los lácteos, también los deslactosados", (restriction) => {
    const blocked = blockedBy(restriction);
    for (const food of [...LACTOSE_FREE, ...WITH_OR_UNKNOWN_LACTOSE, "Caseinato de sodio", "Proteína de suero", "Ghee"]) {
      expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(true);
    }
  });

  it("no bloquea las bebidas vegetales", () => {
    const blocked = blockedBy("alergia a la leche");
    for (const food of ["Leche de coco", "Leche de almendra", "Leche de avena"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(false);
    }
  });
});

describe("sin lácteos", () => {
  it.each(DAIRY_FREE)("«%s» bloquea todos los lácteos, también los deslactosados", (restriction) => {
    const blocked = blockedBy(restriction);
    for (const food of [...LACTOSE_FREE, ...WITH_OR_UNKNOWN_LACTOSE, "Caseinato de sodio"]) {
      expect(violatesRestrictions(food, blocked), `${restriction} → ${food}`).toBe(true);
    }
  });
});

describe("las tres reglas son distintas", () => {
  it("solo la alergia y la dieta sin lácteos bloquean los calificativos «deslactosado» y las proteínas", () => {
    const intolerance = restrictionFoods("intolerancia a la lactosa");
    const allergy = restrictionFoods("alergia a la leche");
    const dairyFree = restrictionFoods("sin lácteos");
    for (const term of ["deslactosado", "deslactosada", "sin lactosa", "caseina"]) {
      expect(intolerance, term).not.toContain(term);
      expect(allergy, term).toContain(term);
      expect(dairyFree, term).toContain(term);
    }
    for (const foods of [intolerance, allergy, dairyFree]) {
      expect(foods).toEqual(expect.arrayContaining(["leche", "queso", "crema", "lactosa"]));
    }
  });

  it("en un hogar con intolerancia y alergia, gana la regla más estricta", () => {
    const blocked = blockedBy("intolerancia a la lactosa", "alergia a la leche");
    for (const food of LACTOSE_FREE) {
      expect(violatesRestrictions(food, blocked), food).toBe(true);
    }
  });
});

describe("texto de la receta con un lácteo deslactosado validado", () => {
  const ingredients = ["Leche deslactosada", "Avena"];

  it("con intolerancia, los pasos pueden decir «la leche» si el ingrediente es deslactosado", () => {
    const blocked = blockedBy("intolerancia a la lactosa");
    expect(isTextSafe("Calienta la leche y agrega la avena.", blocked, ingredients)).toBe(true);
    // Sin ese ingrediente validado, «la leche» sola no se sabe si tiene lactosa.
    expect(isTextSafe("Calienta la leche y agrega la avena.", blocked)).toBe(false);
    // Otros lácteos siguen bloqueados.
    expect(isTextSafe("Sirve con queso rallado.", blocked, ingredients)).toBe(false);
  });

  it("con alergia a la leche, un ingrediente deslactosado no relaja nada", () => {
    const blocked = blockedBy("alergia a la leche");
    expect(isTextSafe("Calienta la leche y agrega la avena.", blocked, ingredients)).toBe(false);
  });
});

describe("variantes de leche en pasos y recomendaciones (ingrediente validado: «Leche deslactosada»)", () => {
  const intolerance = blockedBy("intolerancia a la lactosa");
  const ingredients = ["Leche deslactosada", "Avena", "Plátano"];
  const safe = (text: string, names: readonly string[] = ingredients, blocked = intolerance) => isTextSafe(text, blocked, names);

  it.each([
    "Calienta la leche.",
    "Calienta la leche a fuego bajo y agrega la avena.",
    "Vierte la leche tibia sobre la avena.",
    "Licúa el plátano con la leche, luego sirve.",
    "Agrega la leche deslactosada poco a poco.",
    "Usa leche sin lactosa si te falta.",
  ])("paso compatible: «%s»", (step) => {
    expect(safe(step)).toBe(true);
  });

  it.each([
    "Calienta la leche entera.",
    "Agrega leche entera y la avena.",
    "Calienta la leche deslactosada y después agrega leche entera.",
    "Usa leche condensada para endulzar.",
    "Agrega leche evaporada.",
    "Sirve con un chorrito de leche semidescremada.",
  ])("paso con otra variante de leche: «%s» se bloquea", (step) => {
    expect(safe(step)).toBe(false);
  });

  it.each([
    "Agrega leche de vaca.",
    "Agrega la leche light.",
    "Agrega la leche sin hervir.",
    "Agrega la leche baja en lactosa.",
  ])("paso ambiguo (variante no reconocida): «%s» se bloquea", (step) => {
    expect(safe(step)).toBe(false);
  });

  it("«la leche» es ambigua si otro ingrediente también se llama leche", () => {
    const names = ["Leche deslactosada", "Leche de coco", "Avena"];
    expect(safe("Calienta la leche.", names)).toBe(false);
    // Nombrar la variante sí es inequívoco.
    expect(safe("Calienta la leche deslactosada y la leche de coco.", names)).toBe(true);
  });

  it("recomendaciones: la misma regla", () => {
    expect(safe("Si la quieres más cremosa, usa más leche.")).toBe(true);
    expect(safe("Si la quieres más cremosa, usa leche entera.")).toBe(false);
  });

  it("recetas con varios lácteos: cada uno se vincula solo con su propio ingrediente", () => {
    const names = ["Leche deslactosada", "Queso panela deslactosado", "Tortilla"];
    expect(safe("Calienta la leche. Agrega el queso rallado.", names)).toBe(true);
    expect(safe("Mezcla la leche con el queso.", names)).toBe(true);
    // El queso deslactosado no autoriza otro queso ni otros lácteos.
    expect(safe("Agrega queso oaxaca.", names)).toBe(false);
    expect(safe("Agrega la crema.", names)).toBe(false);
    expect(safe("Unta mantequilla.", names)).toBe(false);
    // La leche deslactosada no autoriza «queso» si el queso del platillo no es deslactosado.
    expect(safe("Agrega el queso.", ["Leche deslactosada", "Tortilla"])).toBe(false);
  });

  it("alergia a la leche: bloquea todos los casos, también los «compatibles» para intolerancia", () => {
    const allergy = blockedBy("alergia a la leche");
    for (const step of [
      "Calienta la leche.",
      "Agrega la leche deslactosada poco a poco.",
      "Usa leche sin lactosa si te falta.",
      "Calienta la leche entera.",
      "Agrega leche de vaca.",
      "Mezcla la leche con el queso.",
    ]) {
      expect(safe(step, ["Leche deslactosada", "Queso panela deslactosado"], allergy), step).toBe(false);
    }
  });
});

describe("platillos de ejemplo deslactosados", () => {

  it("los platillos de ejemplo deslactosados son aptos para intolerancia, no para alergia", () => {
    const dishes = SAMPLE_MENUS.flatMap((sample) => MEALS.flatMap((meal) => sample[meal]))
      .filter((dish) => dish.ingredients.some(([name]) => /deslactosad/i.test(name)));
    expect(dishes.length).toBeGreaterThan(0);
    const intolerance = blockedBy("intolerancia a la lactosa");
    const allergy = blockedBy("alergia a la leche");
    for (const dish of dishes) {
      const names = dish.ingredients.map(([name]) => name);
      expect(names.some((name) => violatesRestrictions(name, intolerance)), dish.name).toBe(false);
      expect(isTextSafe(dish.name, intolerance, names), dish.name).toBe(true);
      expect(names.some((name) => violatesRestrictions(name, allergy)), dish.name).toBe(true);
    }
  });
});
