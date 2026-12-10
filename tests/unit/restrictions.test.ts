import { describe, expect, it } from "vitest";
import { expandRestrictions, violatesRestrictions } from "@/modules/menu/lib/restrictions";

// T103 — restricciones y sinónimos (RN3).
const blockedBy = (restriction: string) => expandRestrictions([restriction], []);

describe("expandRestrictions y violatesRestrictions", () => {
  it('"sin mariscos" bloquea mariscos y pescados', () => {
    const blocked = blockedBy("Sin mariscos");
    for (const food of ["Camarón", "Pescado", "Atún en lata", "Pulpo", "Calamar", "Ostiones", "Mejillón", "Jaiba", "Langosta"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(true);
    }
  });

  it('"sin lácteos" bloquea leche, queso, crema, mantequilla y yogur', () => {
    const blocked = blockedBy("sin lácteos");
    for (const food of ["Leche entera", "Queso fresco", "Crema", "Mantequilla", "Yogur natural"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(true);
    }
  });

  it('"sin gluten" bloquea trigo, harina de trigo, pan y pasta de trigo', () => {
    const blocked = blockedBy("sin gluten");
    for (const food of ["Trigo", "Harina de trigo", "Pan de caja", "Pasta de trigo"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(true);
    }
  });

  it("los rechazos libres se comparan por normalizeName", () => {
    const blocked = expandRestrictions([], ["Hígados de pollo", "cilantro"]);
    expect(violatesRestrictions("higado de pollo", blocked)).toBe(true);
    expect(violatesRestrictions("Cilantro picado", blocked)).toBe(true);
  });

  it('"sin X" sin sinónimos conocidos bloquea X', () => {
    expect(violatesRestrictions("Cacahuates", blockedBy("sin cacahuate"))).toBe(true);
  });

  it("los alimentos no relacionados pasan", () => {
    const blocked = expandRestrictions(["sin mariscos", "sin lácteos", "sin gluten"], ["hígado"]);
    for (const food of ["Arroz", "Frijol negro", "Huevo", "Tortilla de maíz", "Pechuga de pollo", "Jitomate", "Papa"]) {
      expect(violatesRestrictions(food, blocked), food).toBe(false);
    }
  });

  it("compara palabras completas, no fragmentos", () => {
    const blocked = blockedBy("sin gluten");
    expect(violatesRestrictions("Papaya", blocked)).toBe(false);
    expect(violatesRestrictions("Pan", blocked)).toBe(true);
  });
});
