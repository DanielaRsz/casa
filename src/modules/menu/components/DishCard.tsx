import Link from "next/link";
import { ChevronRight, Moon, Sun, Sunrise, type LucideIcon } from "lucide-react";
import { MoneyText } from "@/core/ui/MoneyText";
import { addDays, formatShortDate } from "@/core/dates";
import type { MenuDish } from "../queries";
import { MEAL_LABEL, type Meal } from "../schemas";
import { NutritionInline } from "./NutritionFacts";
import type { NutritionTargets } from "@/modules/health/conditions";
import { dishHealthWarnings } from "@/modules/health/guidance";

type Props = { dish: MenuDish; startDate: string; href?: string; healthTargets?: NutritionTargets };

const BADGE = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

export const MEAL_STYLE: Record<Meal, { icon: LucideIcon; chip: string }> = {
  desayuno: { icon: Sunrise, chip: "bg-gradient-to-br from-amber-300 to-orange-500" },
  comida: { icon: Sun, chip: "bg-gradient-to-br from-orange-400 to-rose-500" },
  cena: { icon: Moon, chip: "bg-gradient-to-br from-indigo-400 to-violet-600" },
};

/** Platillo de un día del menú, con sus insignias (FR-016). */
export function DishCard({ dish, startDate, href = `/menu/${dish.id}`, healthTargets = {} }: Props) {
  const warnings = dishHealthWarnings(dish.nutrition, healthTargets);
  const usesPantry = dish.ingredients.some((ingredient) => ingredient.from_pantry);
  const origin = dish.leftoverOrigin
    ? `${MEAL_LABEL[dish.leftoverOrigin.meal].toLowerCase()} del ${formatShortDate(addDays(startDate, dish.leftoverOrigin.day_index))}`
    : null;
  const { icon: Icon, chip } = MEAL_STYLE[dish.meal];

  return (
    <Link href={href} className={`card pressable flex min-h-20 items-center gap-3 p-4 ${dish.cooked_at ? "opacity-70" : ""}`}>
      <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center self-start rounded-2xl text-white shadow-md ${chip}`}>
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[11px] font-bold tracking-wider text-neutral-400 uppercase">{MEAL_LABEL[dish.meal]}</span>
        <span className={`leading-snug font-semibold ${dish.cooked_at ? "text-neutral-500 line-through decoration-neutral-300" : ""}`}>{dish.name}</span>
        {dish.nutrition ? <NutritionInline nutrition={dish.nutrition} /> : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {dish.is_leftover ? (
            <span className={`${BADGE} bg-teal-100 text-teal-800`}>Sobrante de {origin ?? "un platillo anterior"}</span>
          ) : (
            <MoneyText cents={dish.estimated_cost_cents} className="text-sm font-medium text-neutral-600" />
          )}
          {usesPantry ? <span className={`${BADGE} bg-emerald-100 text-emerald-800`}>Usa tu alacena</span> : null}
          {dish.isDoublePortion ? <span className={`${BADGE} bg-sky-100 text-sky-800`}>Porción doble</span> : null}
          {warnings.map((warning) => (
            <span key={warning.label} className={`${BADGE} bg-amber-100 text-amber-900`}>{warning.label}</span>
          ))}
          {dish.cooked_at ? <span className={`${BADGE} bg-neutral-200 text-neutral-700`}>✓ Cocinado</span> : null}
        </div>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-neutral-300" />
    </Link>
  );
}
