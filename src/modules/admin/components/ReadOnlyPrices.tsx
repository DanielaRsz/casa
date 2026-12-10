import { MoneyText } from "@/core/ui/MoneyText";
import type { PriceRow } from "../queries";

/** Precios recordados del usuario, en solo lectura (FR-026). */
export function ReadOnlyPrices({ prices }: { prices: PriceRow[] }) {
  if (prices.length === 0) {
    return <p className="text-sm text-neutral-500">Aún no hay precios recordados.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-neutral-100">
      {prices.map((price) => (
        <li key={`${price.normalized_name}|${price.base_unit}`} className="flex items-center justify-between gap-2 py-2">
          <span className="min-w-0 truncate">{price.normalized_name}</span>
          <span className="flex shrink-0 items-center gap-1 text-sm">
            <MoneyText cents={price.price_cents} source={price.source} />
            <span className="text-neutral-500">/ {price.base_unit}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
