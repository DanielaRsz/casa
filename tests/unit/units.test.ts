import { describe, expect, it } from "vitest";
import { convertQty, lineCostCents, toBaseUnit } from "@/core/units";

// T020 — conversión de unidades y costo por línea.
describe("convertQty", () => {
  it("convierte entre g y kg", () => {
    expect(convertQty(500, "g", "kg")).toBe(0.5);
    expect(convertQty(1.5, "kg", "g")).toBe(1500);
  });

  it("convierte entre ml y l", () => {
    expect(convertQty(250, "ml", "l")).toBe(0.25);
    expect(convertQty(2, "l", "ml")).toBe(2000);
  });

  it("devuelve la misma cantidad con la misma unidad", () => {
    expect(convertQty(3, "pieza", "pieza")).toBe(3);
  });

  it("devuelve null con unidades incompatibles", () => {
    expect(convertQty(1, "kg", "l")).toBeNull();
    expect(convertQty(1, "pieza", "g")).toBeNull();
    expect(convertQty(1, "paquete", "pieza")).toBeNull();
  });
});

describe("toBaseUnit", () => {
  it("lleva g a kg y ml a l", () => {
    expect(toBaseUnit(200, "g")).toEqual({ quantity: 0.2, unit: "kg" });
    expect(toBaseUnit(750, "ml")).toEqual({ quantity: 0.75, unit: "l" });
  });

  it("deja igual las unidades base", () => {
    expect(toBaseUnit(2, "kg")).toEqual({ quantity: 2, unit: "kg" });
    expect(toBaseUnit(6, "pieza")).toEqual({ quantity: 6, unit: "pieza" });
    expect(toBaseUnit(1, "paquete")).toEqual({ quantity: 1, unit: "paquete" });
  });
});

describe("lineCostCents", () => {
  it("multiplica la cantidad en unidad base por el precio unitario", () => {
    expect(lineCostCents(2, "kg", 3000)).toBe(6000);
    expect(lineCostCents(12, "pieza", 350)).toBe(4200);
  });

  it("convierte a la unidad base antes de multiplicar", () => {
    expect(lineCostCents(500, "g", 3000)).toBe(1500);
  });

  it("redondea hacia arriba los centavos fraccionarios", () => {
    expect(lineCostCents(333, "g", 1000)).toBe(333);
    expect(lineCostCents(0.3333, "kg", 1000)).toBe(334);
  });

  it("no suma un centavo por errores de punto flotante", () => {
    expect(lineCostCents(200, "g", 3000)).toBe(600);
    expect(lineCostCents(0.1, "kg", 3000)).toBe(300);
  });
});
