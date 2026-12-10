"use client";

import { Plus, X } from "lucide-react";
import { FOODS, findFood } from "@/modules/foods/catalog";
import { UNITS, type Unit } from "@/core/units";

export type IngredientDraft = { key: string; name: string; quantity: string; unit: Unit };

export const newIngredient = (): IngredientDraft => ({ key: Math.random().toString(36).slice(2), name: "", quantity: "", unit: "g" });

type Props = { rows: IngredientDraft[]; onChange: (rows: IngredientDraft[]) => void };

const INPUT = "min-h-11 rounded-xl border border-neutral-200 bg-white px-3 text-base shadow-sm focus:outline-2 focus:outline-brand";

/** Filas de ingredientes con autocompletado del catálogo (al elegir uno se sugiere su unidad). */
export function IngredientRows({ rows, onChange }: Props) {
  const update = (key: string, patch: Partial<IngredientDraft>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  return (
    <div className="flex flex-col gap-2">
      <datalist id="foods-catalog">
        {FOODS.map((food) => <option key={food.key} value={food.name} />)}
      </datalist>
      {rows.map((row, index) => {
        const food = row.name.trim().length >= 2 ? findFood(row.name) : null;
        return (
          <div key={row.key} className="flex flex-col gap-1.5 rounded-2xl bg-neutral-50 p-2">
            <div className="flex items-center gap-2">
              <span aria-hidden className="w-7 text-center text-xl">{food?.emoji ?? "🥄"}</span>
              <input list="foods-catalog" aria-label={`Ingrediente ${index + 1}`} value={row.name} placeholder="Ej. pechuga de pollo"
                onChange={(event) => {
                  const match = findFood(event.target.value);
                  const exact = match && match.name === event.target.value;
                  update(row.key, { name: event.target.value, ...(exact && row.quantity === "" ? { unit: match.unit } : {}) });
                }}
                className={`${INPUT} min-w-0 flex-1`} />
              <button type="button" aria-label={`Quitar ingrediente ${index + 1}`} onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
                disabled={rows.length === 1} className="flex size-10 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-200 disabled:opacity-30">
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <div className="flex gap-2 pl-9">
              <input inputMode="decimal" aria-label={`Cantidad de ingrediente ${index + 1}`} value={row.quantity} placeholder="Cantidad"
                onChange={(event) => update(row.key, { quantity: event.target.value })} className={`${INPUT} w-28 tabular-nums`} />
              <select aria-label={`Unidad de ingrediente ${index + 1}`} value={row.unit}
                onChange={(event) => update(row.key, { unit: event.target.value as Unit })} className={`${INPUT} flex-1`}>
                {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
              </select>
            </div>
            {food ? (
              <p className="pl-9 text-[11px] text-neutral-500 tabular-nums">
                {food.name}: {food.per100.kcal} kcal · P {food.per100.protein_g} · C {food.per100.carbs_g} · G {food.per100.fat_g} /100 g
              </p>
            ) : null}
          </div>
        );
      })}
      {rows.length < 30 ? (
        <button type="button" onClick={() => onChange([...rows, newIngredient()])}
          className="pressable flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-300 text-sm font-semibold text-neutral-600 hover:border-brand hover:text-brand">
          <Plus aria-hidden className="size-4" /> Agregar ingrediente
        </button>
      ) : null}
    </div>
  );
}
