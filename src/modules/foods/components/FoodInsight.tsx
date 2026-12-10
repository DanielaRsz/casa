"use client";

import { CircleCheck, Info, ShieldAlert, TriangleAlert } from "lucide-react";
import { formatNutrient } from "@/modules/menu/lib/nutrition";
import { MacroBar } from "@/modules/menu/components/NutritionFacts";
import type { Unit } from "@/core/units";
import type { AdviceLevel, FoodAdvice } from "../advisor";
import { CATEGORY_LABEL, scaleNutrition, toGrams, type Food } from "../catalog";

export const LEVEL_STYLE: Record<AdviceLevel, { badge: string; label: string }> = {
  evitar: { badge: "bg-red-100 text-red-800", label: "Evitar" },
  moderar: { badge: "bg-amber-100 text-amber-900", label: "Con moderación" },
  recomendado: { badge: "bg-emerald-100 text-emerald-800", label: "Recomendado" },
  neutral: { badge: "bg-neutral-100 text-neutral-600", label: "Sin alertas" },
};

export function AdviceBadge({ level }: { level: AdviceLevel }) {
  if (level === "neutral") return null;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${LEVEL_STYLE[level].badge}`}>{LEVEL_STYLE[level].label}</span>;
}

type Props = {
  food: Food;
  advice: FoodAdvice;
  quantity?: number;
  unit?: Unit;
  tip?: string | null;
  onSwap?: (name: string) => void;
};

/** Ficha de un alimento: macros por 100 g y por la cantidad elegida, y avisos para el hogar. */
export function FoodInsight({ food, advice, quantity, unit, tip, onSwap }: Props) {
  const grams = quantity !== undefined && unit ? toGrams(quantity, unit, food.pieceG) : null;
  const scaled = grams !== null && grams > 0 ? scaleNutrition(food.per100, grams) : null;
  const cells = [
    { key: "protein_g", label: "Proteína", color: "text-protein" },
    { key: "carbs_g", label: "Carbos", color: "text-carbs" },
    { key: "fat_g", label: "Grasa", color: "text-fat" },
    { key: "fiber_g", label: "Fibra", color: "text-fiber" },
  ] as const;

  return (
    <div className="flex animate-pop flex-col gap-3 rounded-3xl bg-neutral-50 p-4 ring-1 ring-black/5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="flex size-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">{food.emoji}</span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold">{food.name}</span>
          <span className="text-xs text-neutral-500">{CATEGORY_LABEL[food.category]} · por 100 g</span>
        </div>
        <AdviceBadge level={advice.level} />
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-gradient text-2xl font-extrabold tabular-nums">{food.per100.kcal} kcal</span>
        {scaled ? (
          <span className="text-xs font-semibold text-neutral-600 tabular-nums">
            En tu cantidad: {formatNutrient("kcal", scaled.kcal)}
          </span>
        ) : null}
      </div>
      <MacroBar nutrition={food.per100} />
      <dl className="grid grid-cols-4 gap-1.5 text-center">
        {cells.map((cell) => (
          <div key={cell.key} className="rounded-xl bg-white px-1 py-1.5 shadow-sm">
            <dt className={`text-[10px] font-semibold ${cell.color}`}>{cell.label}</dt>
            <dd className="text-sm font-bold tabular-nums">{food.per100[cell.key]} g</dd>
            {scaled ? <dd className="text-[10px] text-neutral-500 tabular-nums">{scaled[cell.key]} g tuyos</dd> : null}
          </div>
        ))}
      </dl>

      {advice.reasons.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {advice.reasons.map((reason) => {
            const Icon = reason.level === "evitar" ? ShieldAlert : reason.level === "moderar" ? TriangleAlert : CircleCheck;
            const color = reason.level === "evitar" ? "text-red-700" : reason.level === "moderar" ? "text-amber-800" : "text-emerald-700";
            return (
              <li key={reason.text} className={`flex gap-2 text-sm ${color}`}>
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
                {reason.text}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex gap-2 text-sm text-neutral-600">
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
          Sin alertas para tu hogar.
        </p>
      )}

      {advice.swaps.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-neutral-500">Mejor prueba:</span>
          <div className="flex flex-wrap gap-1.5">
            {advice.swaps.map((swap) =>
              onSwap ? (
                <button key={swap} type="button" onClick={() => onSwap(swap)}
                  className="pressable min-h-9 rounded-full bg-white px-3 text-xs font-semibold text-emerald-800 shadow-sm ring-1 ring-emerald-200">
                  {swap}
                </button>
              ) : (
                <span key={swap} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">{swap}</span>
              ),
            )}
          </div>
        </div>
      ) : null}
      {tip ? (
        <p className="flex gap-2 text-xs text-neutral-600">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" /> {tip}
        </p>
      ) : null}
    </div>
  );
}
