import { convertQty, lineCostCents, toBaseUnit, type BaseUnit, type Unit } from "@/core/units";

export type PriceSource = "estimado" | "ticket" | "manual";

export type NeededIngredient = { name: string; normalized_name: string; quantity: number; unit: Unit };
export type ShoppingDish = { ingredients: NeededIngredient[]; cooked?: boolean };
export type PantryStock = { normalized_name: string; quantity: number; unit: Unit; expires_on: string | null };
export type RememberedPrice = { price_cents: number; source: PriceSource };

export type ShoppingLine = {
  name: string;
  normalized_name: string;
  quantity: number;
  unit: BaseUnit;
  unit_price_cents: number;
  price_cents: number;
  price_source: PriceSource;
};

export type BuildShoppingListInput = {
  dishes: ShoppingDish[];
  pantry: PantryStock[];
  /** Precios recordados por clave `priceKey(nombre, unidad base)`. */
  prices: Map<string, RememberedPrice>;
  /** Estimaciones de la IA por clave `priceKey`, en centavos por unidad base. */
  aiEstimates?: Map<string, number>;
  /** Hoy (YYYY-MM-DD). Lo caducado (`expires_on < today`) no cuenta como disponible. */
  today: string;
};

/** Clave de precio: nombre normalizado + unidad base. */
export const priceKey = (normalizedName: string, baseUnit: BaseUnit) => `${normalizedName}|${baseUnit}`;

const round2Up = (value: number) => Math.ceil(value * 100 - 1e-9) / 100;

/**
 * Lista de compras = lo necesario de los platillos NO cocinados − lo disponible en la alacena,
 * con conversión de unidades, agrupada por producto y unidad base. El precio recordado (ticket o
 * manual, el más reciente) tiene prioridad sobre la estimación de la IA (FR-013, RN2).
 */
export function buildShoppingList(input: BuildShoppingListInput): { items: ShoppingLine[]; totalCents: number } {
  const { dishes, pantry, prices, aiEstimates = new Map<string, number>(), today } = input;

  const needs = new Map<string, { name: string; normalized_name: string; unit: BaseUnit; quantity: number }>();
  for (const dish of dishes) {
    if (dish.cooked) {
      continue;
    }
    for (const ingredient of dish.ingredients) {
      const base = toBaseUnit(ingredient.quantity, ingredient.unit);
      const key = priceKey(ingredient.normalized_name, base.unit);
      const current = needs.get(key);
      if (current) {
        current.quantity += base.quantity;
      } else {
        needs.set(key, { name: ingredient.name, normalized_name: ingredient.normalized_name, unit: base.unit, quantity: base.quantity });
      }
    }
  }

  const items: ShoppingLine[] = [];
  for (const [key, need] of needs) {
    const available = pantry
      .filter((item) => item.normalized_name === need.normalized_name)
      .filter((item) => item.expires_on === null || item.expires_on >= today)
      .reduce((sum, item) => sum + (convertQty(item.quantity, item.unit, need.unit) ?? 0), 0);

    const missing = need.quantity - available;
    if (missing <= 1e-9) {
      continue;
    }
    const quantity = Math.max(round2Up(missing), 0.01);
    const remembered = prices.get(key);
    const unitPrice = remembered?.price_cents ?? aiEstimates.get(key) ?? 0;
    items.push({
      name: need.name,
      normalized_name: need.normalized_name,
      quantity,
      unit: need.unit,
      unit_price_cents: unitPrice,
      price_cents: lineCostCents(quantity, need.unit, unitPrice),
      price_source: remembered?.source ?? "estimado",
    });
  }

  items.sort((a, b) => a.name.localeCompare(b.name, "es-MX"));
  return { items, totalCents: items.reduce((sum, item) => sum + item.price_cents, 0) };
}
