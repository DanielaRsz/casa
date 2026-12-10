import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { MoneyText } from "@/core/ui/MoneyText";
import { requireUser } from "@/modules/auth/guards";
import { NutritionFacts } from "@/modules/menu/components/NutritionFacts";
import { CookedButton } from "@/modules/menu/components/CookedButton";
import { RecipeSteps } from "@/modules/menu/components/RecipeSteps";
import { ReplaceDishButton } from "@/modules/menu/components/ReplaceDishButton";
import { SubstituteIngredientSheet } from "@/modules/menu/components/SubstituteIngredientSheet";
import { getDish } from "@/modules/menu/queries";
import { HealthWarnings } from "@/modules/health/components/HealthWarnings";
import { dishHealthWarnings, mergeTargets } from "@/modules/health/guidance";
import { getProfile, toProfile } from "@/modules/profile/queries";
import { advisorContextFrom } from "@/modules/foods/advisor";
import { DishAdvice } from "@/modules/household/components/DishAdvice";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { MEAL_LABEL } from "@/modules/menu/schemas";
import { RecipeBody } from "@/modules/recipes/components/RecipeBody";
import { SaveRecipeButton } from "@/modules/recipes/components/SaveRecipeButton";
import { isDishSaved } from "@/modules/recipes/queries";
import { addDays, formatShortDate } from "@/core/dates";

export const metadata: Metadata = { title: "Platillo" };

/** Platillo del menú: ingredientes, receta y acciones del dueño (US4, US5, US6, FR-030). */
export default async function DishPage({ params }: PageProps<"/menu/[dishId]">) {
  const { dishId } = await params;
  const { supabase, user } = await requireUser();
  const found = await getDish(supabase, user.id, dishId);
  if (!found) {
    notFound();
  }
  const { dish, menu, isOwner } = found;
  const active = menu.status === "activo";
  const [saved, ownerProfile] = await Promise.all([
    isOwner ? isDishSaved(supabase, user.id, dish.id) : false,
    isOwner ? getProfile(supabase, user.id) : toProfile(null),
  ]);
  const warnings = dishHealthWarnings(dish.nutrition, mergeTargets(ownerProfile.healthConditions));
  const { icon: MealIcon, chip } = MEAL_STYLE[dish.meal];
  const backHref = !isOwner
    ? dish.user_id ? `/admin/usuarios/${dish.user_id}` : "/admin/usuarios"
    : active
      ? `/?dia=${dish.day_index}`
      : `/menu/historial/${menu.id}?dia=${dish.day_index}`;

  return (
    <>
      <Header title={MEAL_LABEL[dish.meal]} backHref={backHref} />
      <main className="flex flex-col gap-5 px-4 py-4">
        <div className="card flex animate-fade-up flex-col gap-2 p-5">
          <div className="flex items-center gap-2">
            <span aria-hidden className={`flex size-9 items-center justify-center rounded-xl text-white shadow ${chip}`}>
              <MealIcon className="size-4" />
            </span>
            <p className="text-sm font-medium text-neutral-500 capitalize">
              {formatShortDate(addDays(menu.start_date, dish.day_index))} · {MEAL_LABEL[dish.meal]}
            </p>
          </div>
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{dish.name}</h1>
          <p className="text-sm text-neutral-600">
            Para {menu.household_size} {menu.household_size === 1 ? "persona" : "personas"}
            {dish.isDoublePortion ? " · porción doble (sobra para después)" : ""}
          </p>
          {!dish.is_leftover ? (
            <p className="text-sm text-neutral-600">
              Costo estimado: <MoneyText cents={dish.estimated_cost_cents} />
            </p>
          ) : null}
          {!isOwner ? (
            <span className="mt-1 w-fit rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-medium">Solo lectura</span>
          ) : null}
        </div>

        {dish.nutrition ? (
          <NutritionFacts nutrition={dish.nutrition} title="Nutrición por persona" note="Valores aproximados de una porción." />
        ) : null}
        <HealthWarnings warnings={warnings} />
        <DishAdvice
          meal={dish.meal}
          nutrition={dish.nutrition}
          ingredients={dish.ingredients}
          members={ownerProfile.members}
          advisor={advisorContextFrom(ownerProfile)}
        />

        <RecipeBody
          ingredients={dish.ingredients.map((item) => ({ ...item, badge: item.from_pantry ? "de tu alacena" : undefined }))}
          steps={<RecipeSteps dishId={dish.id} initialSteps={dish.recipe_steps} initialTips={dish.recipe_tips} readOnly={!isOwner} />}
        />

        {isOwner ? (
          <section aria-label="Acciones" className="card flex flex-col gap-3 p-4">
            {active ? <CookedButton dishId={dish.id} cooked={dish.cooked_at !== null} /> : null}
            <SaveRecipeButton dishId={dish.id} saved={saved} />
            {active ? <ReplaceDishButton dishId={dish.id} cooked={dish.cooked_at !== null} /> : null}
            {active && !dish.is_leftover && dish.ingredients.length > 0 ? (
              <SubstituteIngredientSheet dishId={dish.id} ingredients={dish.ingredients} cooked={dish.cooked_at !== null} />
            ) : null}
          </section>
        ) : null}
      </main>
    </>
  );
}
