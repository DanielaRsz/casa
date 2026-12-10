"use client";

import { Trash2 } from "lucide-react";
import { UNITS, type Unit } from "@/core/units";
import type { PantryStockItem } from "./ReviewList";
import type { ReviewDraft } from "./useCaptureFlow";

type Props = {
  item: ReviewDraft;
  showPrice: boolean;
  /** Lo que ya hay en la alacena con el mismo nombre. */
  owned?: PantryStockItem[];
  /** Si se actualizará (true) o se sumará (false) a lo que ya hay. */
  replace?: boolean;
  onChange: (item: ReviewDraft) => void;
  onRemove: () => void;
  errors?: string[] | undefined;
};

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const INPUT = "min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-2 text-base";

/** Renglón editable de la revisión. «Revisar» marca lo dudoso y desaparece al editarlo (CL5). */
export function ReviewItemRow({ item, showPrice, owned = [], replace = false, onChange, onRemove, errors }: Props) {
  const edit = (patch: Partial<ReviewDraft>) => onChange({ ...item, ...patch, uncertain: false });

  return (
    <li className={`flex flex-col gap-2 rounded-2xl border p-3 ${item.uncertain ? "border-amber-300 bg-amber-50" : "border-neutral-200"}`}>
      <div className="flex items-center gap-2">
        <input value={item.name} onChange={(event) => edit({ name: event.target.value })} aria-label="Nombre"
          placeholder="Nombre del producto" className={`${INPUT} flex-1 font-medium`} />
        {item.uncertain ? (
          <span className="shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-xs font-medium text-amber-900">Revisar</span>
        ) : null}
        <button type="button" onClick={onRemove} aria-label={`Quitar ${item.name || "producto"}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-red-600">
          <Trash2 aria-hidden className="size-5" />
        </button>
      </div>
      <div className={`grid gap-2 ${showPrice ? "grid-cols-3" : "grid-cols-[1fr_1fr_1.4fr]"}`}>
        <input value={item.quantity} onChange={(event) => edit({ quantity: event.target.value })} aria-label="Cantidad"
          inputMode="decimal" className={INPUT} />
        <select value={item.unit} onChange={(event) => edit({ unit: event.target.value as Unit })} aria-label="Unidad" className={INPUT}>
          {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
        </select>
        {showPrice ? (
          <input value={item.price} onChange={(event) => edit({ price: event.target.value })} inputMode="decimal"
            aria-label={`Precio por ${item.unit === "g" ? "kg" : item.unit === "ml" ? "l" : item.unit}`} placeholder="$ precio"
            className={INPUT} />
        ) : (
          <input type="date" value={item.expires_on} onChange={(event) => edit({ expires_on: event.target.value })}
            aria-label="Caducidad" className={INPUT} />
        )}
      </div>
      {owned.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand-dark">
          <span className="font-semibold">
            Ya tienes {owned.map((stock) => `${qty.format(stock.quantity)} ${stock.unit}`).join(" + ")}
          </span>
          <span role="group" aria-label={`Qué hacer con ${item.name}`} className="ml-auto grid grid-cols-2 rounded-lg bg-white p-0.5 text-xs font-semibold">
            <button type="button" aria-pressed={replace} onClick={() => onChange({ ...item, replace: true })}
              className={`min-h-9 rounded-md px-2 ${replace ? "bg-brand text-white" : "text-neutral-600"}`}>Actualizar</button>
            <button type="button" aria-pressed={!replace} onClick={() => onChange({ ...item, replace: false })}
              className={`min-h-9 rounded-md px-2 ${!replace ? "bg-brand text-white" : "text-neutral-600"}`}>Sumar</button>
          </span>
        </div>
      ) : null}
      {errors && errors.length > 0 ? <p className="text-sm text-red-600">{errors[0]}</p> : null}
    </li>
  );
}
