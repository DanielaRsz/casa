import type { ShoppingRow } from "../queries";
import { PriceEditor } from "./PriceEditor";
import { PurchaseCheckbox } from "./PurchaseCheckbox";

type Props = {
  item: ShoppingRow;
  editable: boolean;
  /** Cantidad que ya hay en la alacena (en la unidad de la línea), si hay algo. */
  have?: number;
};

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

/** Línea de la lista de compras: casilla, producto, cantidad y precio con su origen (CL6). */
export function ShoppingItemRow({ item, editable, have = 0 }: Props) {
  const purchased = item.purchased_at !== null;
  return (
    <li className="flex items-center gap-2 border-b border-neutral-100 py-1 last:border-b-0">
      <PurchaseCheckbox itemId={item.id} name={item.name} purchased={purchased} disabled={!editable} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate font-medium ${purchased ? "text-neutral-400 line-through" : ""}`}>{item.name}</span>
        <span className="text-sm text-neutral-500">
          {qty.format(item.quantity)} {item.unit}
          {have > 0 && !purchased ? (
            <span className="ml-1 font-semibold text-brand">
              · tienes {qty.format(have)}, compra {qty.format(Math.max(item.quantity - have, 0))}
            </span>
          ) : null}
        </span>
      </div>
      <PriceEditor itemId={item.id} cents={item.price_cents} source={item.price_source} editable={editable && !purchased} />
    </li>
  );
}
