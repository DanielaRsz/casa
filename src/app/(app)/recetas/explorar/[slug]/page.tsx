import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { advisorContextFrom } from "@/modules/foods/advisor";
import { DishAdvice } from "@/modules/household/components/DishAdvice";
import { MEAL_STYLE } from "@/modules/menu/components/DishCard";
import { NutritionFacts } from "@/modules/menu/components/NutritionFacts";
import { MEAL_LABEL } from "@/modules/menu/schemas";
import { getProfile } from "@/modules/profile/queries";
import { RecipeBody } from "@/modules/recipes/components/RecipeBody";
import { SaveExploreButton } from "@/modules/recipes/components/SaveExploreButton";
import { findExploreRecipe, scaleQuantity } from "@/modules/recipes/lib/explore";
import { findRecipeByName } from "@/modules/recipes/queries";

export const metadata: Metadata = { title: "Receta de ejemplo" };

/** Receta de los menús de ejemplo: ingredientes para tu hogar, nutrición y porción de cada quien. */
export default async function ExploreRecipePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const recipe = findExploreRecipe(slug);
  if (!recipe) {
    notFound();
  }
  const { supabase, user } = await requireUser();
  const [profile, savedId] = await Promise.all([getProfile(supabase, user.id), findRecipeByName(supabase, user.id, recipe.name)]);
  const servings = profile.householdSize ?? 1;
  const { icon: Icon, chip } = MEAL_STYLE[recipe.meal];

  return (
    <>
      <Header title="Receta" backHref="/recetas?vista=explorar" />
      <main className="flex flex-col gap-5 px-4 py-4">
        <div className="card flex animate-fade-up flex-col gap-2 p-5">
          <div className="flex items-center gap-2">
            <span aria-hidden className={`flex size-9 items-center justify-center rounded-xl text-white shadow ${chip}`}>
              <Icon className="size-4" />
            </span>
            <p className="text-sm font-medium text-neutral-500">{MEAL_LABEL[recipe.meal]}</p>
          </div>
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{recipe.name}</h1>
          <p className="flex flex-wrap gap-1.5 text-xs">
            {recipe.collections.map((collection) => (
              <Link key={collection.id} href={`/menu/ejemplos/${collection.id}`}
                className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                Menú {collection.title}
              </Link>
            ))}
          </p>
        </div>

        <NutritionFacts nutrition={recipe.nutrition} title="Nutrición por porción" note="Valores aproximados de una porción." />
        <DishAdvice meal={recipe.meal} nutrition={recipe.nutrition} ingredients={recipe.ingredients}
          members={profile.members} advisor={advisorContextFrom(profile)} />
        <RecipeBody
          ingredients={recipe.ingredients.map((item) => ({ ...item, quantity: scaleQuantity(item.quantity, item.unit, servings) }))}
          steps={<SaveExploreButton slug={recipe.slug} savedId={savedId} />}
        />
        <p className="text-center text-xs text-neutral-500">
          Ingredientes para {servings} {servings === 1 ? "persona" : "personas"} de tu hogar.
        </p>
      </main>
    </>
  );
}
