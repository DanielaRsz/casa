import Link from "next/link";
import { ChevronRight, LayoutGrid } from "lucide-react";
import type { AdvisorContext } from "@/modules/foods/advisor";
import type { HouseholdMember } from "@/modules/household/members";
import { averageDayNutrition } from "@/modules/menu/samples/build";
import { SAMPLE_MENUS } from "@/modules/menu/samples/data";
import { MEAL_LABEL, MEALS, type Meal } from "@/modules/menu/schemas";
import { EXPLORE_RECIPES } from "../lib/explore";
import { blockReason, portionLabels } from "../lib/recommend";
import { ExploreRecipeCard } from "./ExploreRecipeCard";

type Props = { meal: Meal | null; members: HouseholdMember[]; advisor: AdvisorContext };

const FILTER = "flex min-h-9 items-center rounded-full px-3 text-sm font-semibold";

/** Menús de ejemplo y todas sus recetas, filtrables por comida, con avisos y porciones del hogar. */
export function ExploreSection({ meal, members, advisor }: Props) {
  const recipes = EXPLORE_RECIPES.filter((recipe) => meal === null || recipe.meal === meal);
  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <section aria-label="Menús de ejemplo" className="flex flex-col gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <LayoutGrid aria-hidden className="size-5 text-brand" /> Menús de 15 días listos
        </h2>
        <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {SAMPLE_MENUS.map((sample) => {
            const day = averageDayNutrition(sample);
            return (
              <li key={sample.id} className="w-60 shrink-0 snap-start">
                <Link href={`/menu/ejemplos/${sample.id}`} className="pressable flex h-full flex-col gap-2 rounded-3xl bg-hero p-4 text-white shadow-lg">
                  <span className="font-bold">{sample.title}</span>
                  <span className="line-clamp-3 text-xs text-white/75">{sample.description}</span>
                  <span className="mt-auto flex items-center justify-between text-xs font-semibold">
                    ~{day.kcal.toLocaleString("es-MX")} kcal · {Math.round(day.fiber_g)} g fibra
                    <ChevronRight aria-hidden className="size-4" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Recetas" className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[null, ...MEALS].map((option) => (
            <Link key={option ?? "todas"} href={`/recetas?vista=explorar${option ? `&comida=${option}` : ""}`} replace scroll={false}
              aria-current={meal === option ? "true" : undefined}
              className={`${FILTER} ${meal === option ? "bg-brand-gradient text-white shadow" : "bg-white text-neutral-600 ring-1 ring-black/5"}`}>
              {option ? MEAL_LABEL[option] : "Todas"}
            </Link>
          ))}
        </div>
        <p className="text-sm text-neutral-500">{recipes.length} recetas · toca una para ver ingredientes, porciones y guardarla.</p>
        <ul className="flex flex-col gap-3">
          {recipes.map((recipe) => (
            <li key={recipe.slug}>
              <ExploreRecipeCard recipe={recipe} blockedFor={blockReason(recipe, advisor)}
                portions={portionLabels(members, recipe.nutrition.kcal, recipe.meal)} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
