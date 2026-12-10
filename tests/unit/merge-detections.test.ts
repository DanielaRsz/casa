import { describe, expect, it } from "vitest";
import { mergeDetections, type MergeableItem } from "@/modules/capture/lib/merge-detections";

// T073 — combinación de varias fotos en una sola lista.
const item = (overrides: Partial<MergeableItem>): MergeableItem => ({
  name: "Huevos",
  quantity: 12,
  unit: "pieza",
  expires_on: null,
  unit_price_cents: null,
  ...overrides,
});

describe("mergeDetections", () => {
  it('"Huevos 12 pieza" + "huevo 6 pieza" dan una línea de 18 piezas', () => {
    const result = mergeDetections([item({}), item({ name: "huevo", quantity: 6 })]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ normalized_name: "huevo", quantity: 18, unit: "pieza" });
  });

  it('"500 g arroz" + "1 kg arroz" dan 1.5 kg', () => {
    const result = mergeDetections([item({ name: "arroz", quantity: 500, unit: "g" }), item({ name: "Arroz", quantity: 1, unit: "kg" })]);
    expect(result).toEqual([expect.objectContaining({ normalized_name: "arroz", quantity: 1.5, unit: "kg" })]);
  });

  it("unidades incompatibles quedan en líneas separadas", () => {
    const result = mergeDetections([item({ name: "leche", quantity: 1, unit: "l" }), item({ name: "leche", quantity: 2, unit: "pieza" })]);
    expect(result).toHaveLength(2);
  });

  it("conserva la caducidad más próxima y, en tickets, el último precio", () => {
    const result = mergeDetections([
      item({ expires_on: "2026-12-20", unit_price_cents: 300 }),
      item({ expires_on: "2026-12-12", unit_price_cents: null }),
      item({ expires_on: null, unit_price_cents: 350 }),
    ]);
    expect(result[0]).toMatchObject({ expires_on: "2026-12-12", unit_price_cents: 350, quantity: 36 });
  });

  it("la línea combinada es dudosa si alguna fuente lo es", () => {
    const result = mergeDetections([item({ uncertain: false }), item({ uncertain: true })]);
    expect(result[0]?.uncertain).toBe(true);
  });
});
