import { describe, expect, it } from "vitest";
import { buildShoppingList, priceKey, type RememberedPrice } from "@/modules/shopping/lib/build-shopping-list";

// T104 — lista de compras.
const TODAY = "2026-12-08";
const need = (normalized_name: string, quantity: number, unit: "g" | "kg" | "pieza" | "ml" | "l" = "g") => ({
  name: normalized_name,
  normalized_name,
  quantity,
  unit,
});
const noPrices = new Map<string, RememberedPrice>();

describe("buildShoppingList", () => {
  it("con alacena vacía la lista es completa (CL2)", () => {
    const { items } = buildShoppingList({ dishes: [{ ingredients: [need("arroz", 500)] }], pantry: [], prices: noPrices, today: TODAY });
    expect(items).toEqual([expect.objectContaining({ normalized_name: "arroz", quantity: 0.5, unit: "kg" })]);
  });

  it("agrega el mismo ingrediente de varios platillos y resta la alacena con conversión", () => {
    const { items } = buildShoppingList({
      dishes: [{ ingredients: [need("arroz", 500)] }, { ingredients: [need("arroz", 1, "kg")] }],
      pantry: [{ normalized_name: "arroz", quantity: 300, unit: "g", expires_on: null }],
      prices: noPrices,
      today: TODAY,
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.quantity).toBe(1.2);
  });

  it("omite lo que la alacena cubre y los platillos cocinados", () => {
    const { items } = buildShoppingList({
      dishes: [{ ingredients: [need("huevo", 6, "pieza")] }, { ingredients: [need("leche", 1, "l")], cooked: true }],
      pantry: [{ normalized_name: "huevo", quantity: 12, unit: "pieza", expires_on: null }],
      prices: noPrices,
      today: TODAY,
    });
    expect(items).toEqual([]);
  });

  it("los productos caducados de la alacena no cuentan como disponibles", () => {
    const { items } = buildShoppingList({
      dishes: [{ ingredients: [need("leche", 1, "l")] }],
      pantry: [{ normalized_name: "leche", quantity: 2, unit: "l", expires_on: "2026-12-07" }],
      prices: noPrices,
      today: TODAY,
    });
    expect(items[0]?.quantity).toBe(1);
  });

  it("usa el precio recordado antes que la estimación de la IA, con price_source correcto", () => {
    const prices = new Map<string, RememberedPrice>([[priceKey("arroz", "kg"), { price_cents: 2500, source: "ticket" }]]);
    const aiEstimates = new Map([[priceKey("arroz", "kg"), 4000], [priceKey("frijol", "kg"), 3600]]);
    const { items, totalCents } = buildShoppingList({
      dishes: [{ ingredients: [need("arroz", 2, "kg"), need("frijol", 500)] }],
      pantry: [],
      prices,
      aiEstimates,
      today: TODAY,
    });
    const arroz = items.find((item) => item.normalized_name === "arroz");
    const frijol = items.find((item) => item.normalized_name === "frijol");
    expect(arroz).toMatchObject({ price_cents: 5000, price_source: "ticket" });
    expect(frijol).toMatchObject({ price_cents: 1800, price_source: "estimado" });
    expect(totalCents).toBe(6800);
  });
});
