import { PantryItemCard } from "@/modules/pantry/components/PantryItemCard";
import type { PantryItem } from "@/modules/pantry/schemas";

/** Alacena del usuario, sin acciones (FR-026). */
export function ReadOnlyPantry({ items }: { items: PantryItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-neutral-500">La alacena está vacía.</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <PantryItemCard key={item.id} item={item} readOnly />
      ))}
    </ul>
  );
}
