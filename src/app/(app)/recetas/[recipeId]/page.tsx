import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookOpen } from "lucide-react";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { advisorContextFrom } from "@/modules/foods/advisor";
import { DishAdvice } from "@/modules/household/components/DishAdvice";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { NutritionFacts } from "@/modules/menu/components/NutritionFacts";
import { RecipeTips } from "@/modules/menu/components/RecipeTips";
import { StepChecklist } from "@/modules/menu/components/StepChecklist";
import { MEAL_LABEL } from "@/modules/menu/schemas";
import { isOwnHousehold } from "@/modules/household/scope";
import { getProfile, toProfile } from "@/modules/profile/queries";
import { DeleteRecipeButton } from "@/modules/recipes/components/DeleteRecipeButton";
import { RecipeBody } from "@/modules/recipes/components/RecipeBody";
import { getSavedRecipe } from "@/modules/recipes/queries";

export const metadata: Metadata = { title: "Receta" };

/** Detalle de una receta guardada: nutrición, porciones para cada quien, pasos y recomendaciones (US6). */
export default async function SavedRecipePage({ params }: PageProps<"/recetas/[recipeId]">) {
  const { recipeId } = await params;
  const { supabase, user } = await requireUser();
  const recipe = await getSavedRecipe(supabase, recipeId);
  if (!recipe) {
    notFound();
  }
  const isOwner = await isOwnHousehold(supabase, user.id, recipe.household_id);
  // El perfil (integrantes y restricciones) solo es visible para las cuentas del hogar.
  const profile = isOwner ? await getProfile(supabase, user.id) : toProfile(null);
  const style = recipe.meal ? MEAL_STYLE[recipe.meal] : null;
  const Icon = style?.icon ?? BookOpen;

  return (
    <>
      <Header title="Receta" backHref="/recetas" />
      <main className="flex flex-col gap-5 px-4 py-4">
        <div className="card flex animate-fade-up flex-col gap-2 p-5">
          <div className="flex items-center gap-2">
            <span aria-hidden className={`flex size-9 items-center justify-center rounded-xl text-white shadow ${style?.chip ?? "bg-gradient-to-br from-neutral-400 to-neutral-600"}`}>
              <Icon className="size-4" />
            </span>
            <p className="text-sm font-medium text-neutral-500">{recipe.meal ? MEAL_LABEL[recipe.meal] : "Receta"}</p>
          </div>
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{recipe.name}</h1>
          <p className="text-sm text-neutral-600">
            Ingredientes para {recipe.servings} {recipe.servings === 1 ? "porción" : "porciones"}
          </p>
        </div>

        {recipe.nutrition ? (
          <NutritionFacts nutrition={recipe.nutrition} title="Nutrición por porción"
            note={recipe.origin === "manual" ? "Estimada con nuestro catálogo de alimentos." : "Valores aproximados de una porción."} />
        ) : null}
        <DishAdvice meal={recipe.meal} nutrition={recipe.nutrition} ingredients={recipe.ingredients}
          members={profile.members} advisor={advisorContextFrom(profile)} />

        <RecipeBody
          ingredients={recipe.ingredients}
          steps={
            <div className="flex flex-col gap-5">
              <StepChecklist steps={recipe.steps} />
              <RecipeTips tips={recipe.tips ?? []} loading={false} />
            </div>
          }
        />
        {isOwner ? <DeleteRecipeButton id={recipe.id} name={recipe.name} /> : null}
      </main>
    </>
  );
}
