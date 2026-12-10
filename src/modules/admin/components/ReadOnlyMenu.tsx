import Link from "next/link";
import { DishCard } from "@/modules/menu/components/DishCard";
import type { MenuHistoryEntry, MenuWithDishes } from "@/modules/menu/queries";
import { MENU_DAYS } from "@/modules/menu/schemas";
import { BudgetBar } from "@/modules/shopping/components/BudgetBar";
import { ShoppingItemRow } from "@/modules/shopping/components/ShoppingItemRow";
import type { ShoppingListView } from "@/modules/shopping/queries";
import { addDays, formatLongDate, formatShortDate } from "@/core/dates";
import { formatMXN } from "@/core/money";

type Props = { active: MenuWithDishes | null; shopping: ShoppingListView | null; history: MenuHistoryEntry[] };

/**
 * Menú activo, lista de compras e historial, sin acciones (FR-026). Cada platillo abre su página
 * en solo lectura: sin pasos generados muestra «Pasos aún no generados por el usuario» (FR-030).
 */
export function ReadOnlyMenu({ active, shopping, history }: Props) {
  return (
    <div className="flex flex-col gap-6">
      {active ? (
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold">Menú activo · del {formatLongDate(active.menu.start_date)}</h3>
          {Array.from({ length: MENU_DAYS }, (_, day) => (
            <div key={day} className="flex flex-col gap-2">
              <h4 className="text-sm font-medium text-neutral-500 capitalize">{formatShortDate(addDays(active.menu.start_date, day))}</h4>
              <ul className="flex flex-col gap-2">
                {active.dishes.filter((dish) => dish.day_index === day).map((dish) => (
                  <li key={dish.id}><DishCard dish={dish} startDate={active.menu.start_date} /></li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : (
        <p className="text-sm text-neutral-500">No tiene un menú activo.</p>
      )}

      {shopping ? (
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold">Lista de compras</h3>
          <BudgetBar {...shopping} />
          <ul className="flex flex-col">
            {shopping.items.map((item) => <ShoppingItemRow key={item.id} item={item} editable={false} />)}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Menús anteriores ({history.length})</h3>
        {history.map((menu) => (
          <Link key={menu.id} href={`/menu/historial/${menu.id}`} className="min-h-11 content-center text-sm underline">
            Del {formatLongDate(menu.start_date)} · compras {formatMXN(menu.totalCents)}
          </Link>
        ))}
      </section>
    </div>
  );
}
