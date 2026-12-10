import { normalizeName } from "@/core/normalize";
import { convertQty, type Unit } from "@/core/units";

export type MergeableItem = {
  name: string;
  normalized_name?: string;
  quantity: number;
  unit: Unit;
  expires_on: string | null;
  unit_price_cents: number | null;
  uncertain?: boolean;
};

export type MergedItem = {
  name: string;
  normalized_name: string;
  quantity: number;
  unit: Unit;
  expires_on: string | null;
  unit_price_cents: number | null;
  uncertain: boolean;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Combina los productos de varias fotos en una sola lista (FR-008): agrupa por nombre normalizado
 * y unidad compatible (g↔kg, ml↔l), suma cantidades, conserva la caducidad más próxima y el
 * último precio leído. Una línea es dudosa si alguna de sus fuentes lo es (CL5).
 */
export function mergeDetections(items: MergeableItem[]): MergedItem[] {
  const merged: MergedItem[] = [];
  for (const item of items) {
    const normalized = normalizeName(item.normalized_name || item.name);
    const existing = merged.find(
      (line) => line.normalized_name === normalized && convertQty(item.quantity, item.unit, line.unit) !== null,
    );
    if (!existing) {
      merged.push({
        name: item.name.trim(),
        normalized_name: normalized,
        quantity: round2(item.quantity),
        unit: item.unit,
        expires_on: item.expires_on,
        unit_price_cents: item.unit_price_cents,
        uncertain: item.uncertain ?? false,
      });
      continue;
    }
    // Se suma en la unidad mayor para que «500 g + 1 kg» se lea como 1.5 kg.
    const bigger = existing.unit === "g" && item.unit === "kg" ? "kg" : existing.unit === "ml" && item.unit === "l" ? "l" : existing.unit;
    const total = (convertQty(existing.quantity, existing.unit, bigger) ?? 0) + (convertQty(item.quantity, item.unit, bigger) ?? 0);
    existing.unit = bigger;
    existing.quantity = round2(total);
    if (item.expires_on && (!existing.expires_on || item.expires_on < existing.expires_on)) {
      existing.expires_on = item.expires_on;
    }
    if (item.unit_price_cents !== null) {
      existing.unit_price_cents = item.unit_price_cents;
    }
    existing.uncertain = existing.uncertain || (item.uncertain ?? false);
  }
  return merged;
}
