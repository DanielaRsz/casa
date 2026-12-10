import { describe, expect, it } from "vitest";
import { priceKey, type RememberedPrice } from "@/modules/shopping/lib/build-shopping-list";
import { recalcPending, wouldExceedBudget } from "@/modules/shopping/lib/recalc-pending";

// T127 — recálculo de la lista pendiente.
const TODAY = "2026-12-08";
const prices = new Map<string, RememberedPrice>([
  [priceKey("arroz", "kg"), { price_cents: 3000, source: "ticket" }],
  [priceKey("pollo", "kg"), { price_cents: 12000, source: "manual" }],
  [priceKey("lenteja", "kg"), { price_cents: 4000, source: "estimado" }],
]);
const dish = (normalized_name: string, quantity: number, cooked = false) => ({
  cooked,
  ingredients: [{ name: normalized_name, normalized_name, quantity, unit: "kg" as const }],
});

describe("recalcPending", () => {
  it("solo considera los platillos no cocinados", () => {
    const result = recalcPending({ dishes: [dish("arroz", 1), dish("pollo", 1, true)], pantry: [], prices, purchased: [], today: TODAY });
    expect(result.pending.map((line) => line.normalized_name)).toEqual(["arroz"]);
    expect(result.totalCents).toBe(3000);
  });

  it("las líneas compradas se conservan y suman al total", () => {
    const result = recalcPending({
      dishes: [dish("arroz", 1)],
      pantry: [],
      prices,
      purchased: [{ price_cents: 5000 }],
      today: TODAY,
    });
    expect(result).toMatchObject({ pendingCents: 3000, purchasedCents: 5000, totalCents: 8000 });
  });

  it("tras una sustitución el total cambia", () => {
    const before = recalcPending({ dishes: [dish("pollo", 1)], pantry: [], prices, purchased: [], today: TODAY });
    const after = recalcPending({ dishes: [dish("lenteja", 1)], pantry: [], prices, purchased: [], today: TODAY });
    expect(before.totalCents).toBe(12000);
    expect(after.totalCents).toBe(4000);
  });
});

describe("wouldExceedBudget", () => {
  it("devuelve el excedente o null", () => {
    expect(wouldExceedBudget(160_000, 150_000)).toBe(10_000);
    expect(wouldExceedBudget(150_000, 150_000)).toBeNull();
  });
});
