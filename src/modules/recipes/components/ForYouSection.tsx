import { Scale, Sparkles } from "lucide-react";
import type { AdvisorContext } from "@/modules/foods/advisor";
import type { HouseholdMember } from "@/modules/household/members";
import { NutritionFacts } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL, MEALS, type Meal, type Nutrition } from "@/modules/menu/schemas";
import { EXPLORE_RECIPES } from "../lib/explore";
import { balancedDay, householdTarget, portionLabels, recommend, type Recommendation } from "../lib/recommend";
import type { SavedRecipe } from "../queries";
import { AiRecipeSuggestions } from "./AiRecipeSuggestions";
import { ExploreRecipeCard } from "./ExploreRecipeCard";

type Item = { slug: string; name: string; meal: Meal; nutrition: Nutrition; ingredients: { name: string }[]; href: string };
type Props = { members: HouseholdMember[]; advisor: AdvisorContext; saved: SavedRecipe[] };

/** Recomendaciones balanceadas para el hogar: un día completo, las mejores por comida y la IA. */
export function ForYouSection({ members, advisor, saved }: Props) {
  const target = householdTarget(members);
  const hasTargets = members.some((member) => member.age !== null && member.heightCm !== null && member.weightKg !== null);
  const items: Item[] = [
    ...EXPLORE_RECIPES.map((recipe) => ({ ...recipe, href: `/recetas/explorar/${recipe.slug}` })),
    ...saved.flatMap((recipe) =>
      recipe.meal && recipe.nutrition
        ? [{ slug: `mia-${recipe.id}`, name: recipe.name, meal: recipe.meal, nutrition: recipe.nutrition, ingredients: recipe.ingredients, href: `/recetas/${recipe.id}` }]
        : [],
    ),
  ];
  const byMeal = Object.fromEntries(MEALS.map((meal) => [meal, recommend(items, meal, target, advisor, 5)])) as Record<Meal, Recommendation<Item>[]>;
  const day = balancedDay(byMeal, target);

  const card = (item: Recommendation<Item>) => (
    <ExploreRecipeCard recipe={item.recipe} href={item.recipe.href} highlights={item.highlights.slice(0, 3)} cautions={item.cautions}
      portions={portionLabels(members, item.recipe.nutrition.kcal, item.recipe.meal)} />
  );

  return (
    <div className="flex flex-col gap-6 px-4 py-4">
      <p className="rounded-2xl bg-ai-soft p-3 text-sm text-teal-900">
        {hasTargets
          ? `Elegidas para la meta promedio de tu hogar: ${target.kcal.toLocaleString("es-MX")} kcal, ${target.protein_g} g de proteína y ${target.fiber_g} g de fibra al día por persona.`
          : "Usamos la meta de un adulto promedio (2,000 kcal). Agrega edad, altura y peso de cada integrante en Perfil para personalizarlas."}
      </p>

      {day ? (
        <section aria-label="Día balanceado" className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Scale aria-hidden className="size-5 text-brand" /> Un día balanceado
          </h2>
          <ul className="flex flex-col gap-3">
            {day.dishes.map((item) => <li key={item.recipe.slug}>{card(item)}</li>)}
          </ul>
          <NutritionFacts nutrition={day.total} target={{ ...target }} title="Total del día por persona"
            note="Las barras muestran qué tanto se cubre la meta diaria de cada nutriente." />
        </section>
      ) : null}

      {MEALS.map((meal) => (
        <section key={meal} aria-label={`Mejores para ${MEAL_LABEL[meal]}`} className="flex flex-col gap-3">
          <h2 className="text-base font-bold">Mejores para {MEAL_LABEL[meal].toLowerCase()}</h2>
          <ul className="flex flex-col gap-3">
            {byMeal[meal].slice(0, 3).map((item) => <li key={item.recipe.slug}>{card(item)}</li>)}
          </ul>
        </section>
      ))}

      <section aria-label="Recetas nuevas con IA" className="flex flex-col gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Sparkles aria-hidden className="size-5 text-ai" /> Recetas nuevas con IA
        </h2>
        <AiRecipeSuggestions />
      </section>
    </div>
  );
}
