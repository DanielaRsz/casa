"use client";

import { Pencil, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { formatLongDate } from "@/core/dates";
import { adviseFood, type AdvisorContext } from "@/modules/foods/advisor";
import { findFood, scaleNutrition, toGrams } from "@/modules/foods/catalog";
import { AdviceBadge } from "@/modules/foods/components/FoodInsight";
import { deletePantryItem } from "../actions";
import type { PantryItem } from "../schemas";
import { PantryItemForm } from "./PantryItemForm";

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });
const BADGE = "rounded-full px-2 py-0.5 text-[11px] font-bold";

type Props = { item: PantryItem; readOnly?: boolean; advisor?: AdvisorContext };

const EMPTY_ADVISOR: AdvisorContext = { members: [], conditions: [], restrictions: [], disliked: [] };

/** Producto de la alacena con macros, avisos de salud, caducidad (CL7) y acciones. */
export function PantryItemCard({ item, readOnly = false, advisor = EMPTY_ADVISOR }: Props) {
  const food = findFood(item.name);
  const advice = adviseFood(item.name, food, advisor);
  const grams = food ? toGrams(item.quantity, item.unit, food.pieceG) : null;
  const total = food && grams ? scaleNutrition(food.per100, grams) : null;

  return (
    <li className={`card flex items-center gap-3 p-3 ${item.caducado ? "bg-red-50 ring-1 ring-red-200" : ""}`}>
      <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-neutral-50 text-2xl">
        {food?.emoji ?? "🛒"}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold">{item.name}</span>
        <span className="text-sm text-neutral-600">
          {qty.format(item.quantity)} {item.unit}
          {item.expires_on ? ` · caduca el ${formatLongDate(item.expires_on)}` : ""}
        </span>
        {food ? (
          <span className="text-[11px] text-neutral-500 tabular-nums">
            {food.per100.kcal} kcal · P {food.per100.protein_g} · C {food.per100.carbs_g} · G {food.per100.fat_g} /100 g
            {total ? ` · ${total.kcal.toLocaleString("es-MX")} kcal en total` : ""}
          </span>
        ) : null}
        <span className="flex flex-wrap gap-1">
          {item.caducado || item.porCaducar ? (
            <span className={`${BADGE} ${item.caducado ? "bg-red-600 text-white" : "bg-amber-100 text-amber-800"}`}>
              {item.caducado ? "Caducado" : "Por caducar"}
            </span>
          ) : null}
          <AdviceBadge level={advice.level} />
        </span>
        {advice.level === "evitar" || advice.level === "moderar" ? (
          <span className="text-xs text-neutral-500">{advice.reasons[0]?.text}</span>
        ) : null}
      </div>
      {readOnly ? null : (
        <div className="flex shrink-0 flex-col gap-1">
          <PantryItemForm key={`${item.name}|${item.quantity}|${item.unit}|${item.expires_on}`} item={item} advisor={advisor}
            triggerVariant="fantasma" triggerClassName="px-3"
            triggerLabel={<Pencil aria-label={`Editar ${item.name}`} className="size-5" />} />
          <ConfirmDialog
            triggerVariant="fantasma"
            triggerLabel={<Trash2 aria-label={`Eliminar ${item.name}`} className="size-5 text-red-600" />}
            title={`¿Quitar ${item.name}?`}
            description="Se eliminará de tu alacena."
            confirmLabel="Quitar"
            variant="peligro"
            onConfirm={async () => {
              await deletePantryItem({ id: item.id });
            }}
          />
        </div>
      )}
    </li>
  );
}
