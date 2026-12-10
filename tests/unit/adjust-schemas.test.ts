import { describe, expect, it } from "vitest";
import { ReplaceDishInputSchema, SubstituteInputSchema } from "@/modules/menu/schemas";
import { CorrectPriceSchema, MarkInputSchema } from "@/modules/shopping/schemas";

// T126 — esquemas de los ajustes del menú y de compras.
const ID = "3f2c1a8e-5b7d-4c9e-8f1a-2b3c4d5e6f70";

describe("ReplaceDishInputSchema", () => {
  it("acepta un dishId y confirm opcional (false por defecto)", () => {
    expect(ReplaceDishInputSchema.parse({ dishId: ID })).toEqual({ dishId: ID, confirm: false });
    expect(ReplaceDishInputSchema.safeParse({ dishId: "x" }).success).toBe(false);
  });
});

describe("SubstituteInputSchema", () => {
  const valid = { dishId: ID, ingredient: "pollo", replacement: { name: "Lentejas", quantity: "0.5", unit: "kg" } };

  it("acepta un reemplazo con nombre, cantidad > 0 y unidad", () => {
    expect(SubstituteInputSchema.parse(valid).replacement.quantity).toBe(0.5);
  });

  it("rechaza nombre vacío, cantidad ≤ 0 y unidad inválida", () => {
    expect(SubstituteInputSchema.safeParse({ ...valid, replacement: { ...valid.replacement, name: " " } }).success).toBe(false);
    const zero = SubstituteInputSchema.safeParse({ ...valid, replacement: { ...valid.replacement, quantity: 0 } });
    expect(zero.error?.issues[0]?.message).toBe("La cantidad debe ser mayor que 0.");
    expect(SubstituteInputSchema.safeParse({ ...valid, replacement: { ...valid.replacement, unit: "taza" } }).success).toBe(false);
  });
});

describe("CorrectPriceSchema", () => {
  it("convierte el importe en pesos a centavos", () => {
    expect(CorrectPriceSchema.parse({ itemId: ID, lineTotal: "$45.50" }).lineTotal).toBe(4550);
  });

  it("rechaza importes ≤ 0 o no numéricos", () => {
    expect(CorrectPriceSchema.safeParse({ itemId: ID, lineTotal: "0" }).success).toBe(false);
    expect(CorrectPriceSchema.safeParse({ itemId: ID, lineTotal: "gratis" }).error?.issues[0]?.message).toBe(
      "Escribe un importe válido mayor que $0.",
    );
  });
});

describe("MarkInputSchema", () => {
  it("exige un itemId UUID", () => {
    expect(MarkInputSchema.safeParse({ itemId: ID }).success).toBe(true);
    expect(MarkInputSchema.safeParse({}).success).toBe(false);
  });
});
