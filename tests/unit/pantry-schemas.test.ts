import { describe, expect, it } from "vitest";
import { PantryItemSchema } from "@/modules/pantry/schemas";

// T074 — alta o edición manual de productos.
describe("PantryItemSchema", () => {
  const valid = { name: "Arroz", quantity: "1", unit: "kg", expires_on: "" };

  it("acepta un producto válido; la caducidad es opcional", () => {
    expect(PantryItemSchema.parse(valid)).toMatchObject({ name: "Arroz", quantity: 1, unit: "kg", expires_on: null });
    expect(PantryItemSchema.parse({ ...valid, expires_on: "2026-12-31" }).expires_on).toBe("2026-12-31");
    expect(PantryItemSchema.parse({ name: "Sal", quantity: 1, unit: "paquete" }).expires_on).toBeNull();
  });

  it("nombre de 1 a 80 caracteres", () => {
    expect(PantryItemSchema.safeParse({ ...valid, name: "  " }).error?.issues[0]?.message).toBe("Escribe el nombre.");
    expect(PantryItemSchema.safeParse({ ...valid, name: "a".repeat(81) }).success).toBe(false);
  });

  it("cantidad > 0 y unidad válida", () => {
    expect(PantryItemSchema.safeParse({ ...valid, quantity: "0" }).error?.issues[0]?.message).toBe(
      "La cantidad debe ser mayor que 0.",
    );
    expect(PantryItemSchema.safeParse({ ...valid, unit: "taza" }).success).toBe(false);
  });

  it("rechaza fechas inválidas", () => {
    expect(PantryItemSchema.safeParse({ ...valid, expires_on: "mañana" }).success).toBe(false);
  });
});
