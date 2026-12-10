import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL } from "@/modules/menu/schemas";
import type { RecipeOrigin, SavedRecipe } from "../queries";

type Props = { recipe: SavedRecipe; href?: string };

const ORIGIN: Record<RecipeOrigin, { label: string; className: string }> = {
  menu: { label: "De mi menú", className: "bg-green-100 text-green-800" },
  manual: { label: "Mía", className: "bg-sky-100 text-sky-800" },
  ejemplo: { label: "De ejemplo", className: "bg-emerald-100 text-emerald-800" },
  ia: { label: "Sugerida por IA", className: "bg-teal-100 text-teal-800" },
};

/** Tarjeta del recetario: comida, nombre, origen, porciones y nutrición por porción. */
export function RecipeCard({ recipe, href = `/recetas/${recipe.id}` }: Props) {
  const style = recipe.meal ? MEAL_STYLE[recipe.meal] : null;
  const Icon = style?.icon ?? BookOpen;
  return (
    <Link href={href} className="card pressable flex min-h-16 items-center gap-3 p-4">
      <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center self-start rounded-2xl text-white shadow-md ${style?.chip ?? "bg-gradient-to-br from-neutral-400 to-neutral-600"}`}>
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ORIGIN[recipe.origin].className}`}>{ORIGIN[recipe.origin].label}</span>
          {recipe.meal ? <span className="text-[11px] font-bold tracking-wider text-neutral-400 uppercase">{MEAL_LABEL[recipe.meal]}</span> : null}
        </span>
        <span className="leading-snug font-semibold">{recipe.name}</span>
        {recipe.nutrition ? <NutritionInline nutrition={recipe.nutrition} /> : null}
        <span className="text-xs text-neutral-500">
          {recipe.servings} {recipe.servings === 1 ? "porción" : "porciones"} · {recipe.ingredients.length} ingredientes
        </span>
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-neutral-300" />
    </Link>
  );
}
