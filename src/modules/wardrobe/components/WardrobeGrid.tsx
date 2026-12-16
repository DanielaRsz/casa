import Link from "next/link";
import { Shirt } from "lucide-react";
import { CATEGORY_LABEL, COLOR_INFO } from "../catalog";
import type { WardrobeItem } from "../schemas";
import { ColorSwatch } from "./ChipToggle";

/** Cuadrícula de prendas con miniatura (URL firmada), nombre, categoría y colores. */
export function WardrobeGrid({ items }: { items: WardrobeItem[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link href={`/ropa/${item.id}`}
            className="card pressable flex h-full flex-col overflow-hidden focus-visible:outline-2 focus-visible:outline-brand">
            <span className="flex aspect-square items-center justify-center bg-neutral-100">
              {item.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL firmada privada de 1 h
                <img src={item.photoUrl} alt="" loading="lazy" className="size-full object-cover" />
              ) : (
                <Shirt aria-hidden className="size-10 text-neutral-400" />
              )}
            </span>
            <span className="flex flex-1 flex-col gap-1 p-3">
              <span className="line-clamp-2 text-sm font-semibold">{item.name}</span>
              <span className="text-xs text-neutral-500">{CATEGORY_LABEL[item.category]}</span>
              {item.colors.length > 0 ? (
                <span className="flex gap-1" aria-label={`Colores: ${item.colors.map((color) => COLOR_INFO[color].label).join(", ")}`}>
                  {item.colors.map((color) => <ColorSwatch key={color} hex={COLOR_INFO[color].hex} />)}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
