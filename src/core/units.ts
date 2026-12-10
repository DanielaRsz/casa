/** Unidades admitidas; las mismas que el enum `public.unit` de la base de datos. */
export const UNITS = ["pieza", "g", "kg", "ml", "l", "paquete"] as const;
export type Unit = (typeof UNITS)[number];

/** Unidades base en las que se guardan los precios (`ingredient_prices.base_unit`). */
export type BaseUnit = Extract<Unit, "kg" | "l" | "pieza" | "paquete">;

const FACTORS: Partial<Record<`${Unit}>${Unit}`, number>> = {
  "g>kg": 1 / 1000,
  "kg>g": 1000,
  "ml>l": 1 / 1000,
  "l>ml": 1000,
};

/** Convierte entre unidades compatibles; devuelve null si no lo son. Igual que `convert_qty` en SQL. */
export function convertQty(quantity: number, from: Unit, to: Unit): number | null {
  if (from === to) {
    return quantity;
  }
  const factor = FACTORS[`${from}>${to}`];
  return factor === undefined ? null : roundQty(quantity * factor);
}

/** Expresa una cantidad en su unidad base (g → kg, ml → l). */
export function toBaseUnit(quantity: number, unit: Unit): { quantity: number; unit: BaseUnit } {
  switch (unit) {
    case "g":
      return { quantity: roundQty(quantity / 1000), unit: "kg" };
    case "ml":
      return { quantity: roundQty(quantity / 1000), unit: "l" };
    default:
      return { quantity, unit };
  }
}

/**
 * Costo de una línea en centavos: cantidad en unidad base × precio por unidad base,
 * redondeado hacia arriba al centavo (data-model §shopping_items).
 */
export function lineCostCents(quantity: number, unit: Unit, unitPriceCents: number): number {
  const base = toBaseUnit(quantity, unit);
  const raw = base.quantity * unitPriceCents;
  // El margen evita que 0.1 × 3000 = 300.00000000000006 se cobre como 301.
  return Math.ceil(raw - 1e-9);
}

/** Redondea a 6 decimales para no arrastrar errores de punto flotante. */
function roundQty(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
