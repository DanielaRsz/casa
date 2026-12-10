import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL, type Meal, type Nutrition } from "@/modules/menu/schemas";

type Props = {
  recipe: { slug: string; name: string; meal: Meal; nutrition: Nutrition };
  /** Por omisión, el detalle de la receta de ejemplo. */
  href?: string;
  /** Chips de por qué conviene (recomendaciones) o avisos. */
  highlights?: string[];
  cautions?: string[];
  blockedFor?: string | null;
  /** Porción sugerida por integrante, p. ej. «Ana 1¼». */
  portions?: string[];
};

/** Tarjeta de una receta de los menús de ejemplo. */
export function ExploreRecipeCard({ recipe, href, highlights = [], cautions = [], blockedFor = null, portions = [] }: Props) {
  const { icon: Icon, chip } = MEAL_STYLE[recipe.meal];
  return (
    <Link href={href ?? `/recetas/explorar/${recipe.slug}`} className={`card pressable flex items-center gap-3 p-4 ${blockedFor ? "opacity-60" : ""}`}>
      <span aria-hidden className={`flex size-11 shrink-0 items-center justify-center self-start rounded-2xl text-white shadow-md ${chip}`}>
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="text-[11px] font-bold tracking-wider text-neutral-400 uppercase">{MEAL_LABEL[recipe.meal]}</span>
        <span className="leading-snug font-semibold">{recipe.name}</span>
        <NutritionInline nutrition={recipe.nutrition} />
        <span className="flex flex-wrap gap-1">
          {blockedFor ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">{blockedFor}</span> : null}
          {highlights.map((text) => (
            <span key={text} className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">{text}</span>
          ))}
          {cautions.length > 0 ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              {cautions.length} {cautions.length === 1 ? "ingrediente" : "ingredientes"} con moderación
            </span>
          ) : null}
        </span>
        {portions.length > 0 ? <span className="text-xs text-neutral-500">Porciones: {portions.join(" · ")}</span> : null}
      </div>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-neutral-300" />
    </Link>
  );
}
