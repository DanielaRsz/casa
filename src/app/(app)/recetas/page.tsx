import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Compass, Plus } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { advisorContextFrom } from "@/modules/foods/advisor";
import { MEALS, type Meal } from "@/modules/menu/schemas";
import { getProfile } from "@/modules/profile/queries";
import { ExploreSection } from "@/modules/recipes/components/ExploreSection";
import { ForYouSection } from "@/modules/recipes/components/ForYouSection";
import { RecipeCard } from "@/modules/recipes/components/RecipeCard";
import { parseView, RecipesTabs } from "@/modules/recipes/components/RecipesTabs";
import { listSavedRecipes } from "@/modules/recipes/queries";

export const metadata: Metadata = { title: "Recetas" };

type Props = { searchParams: Promise<{ vista?: string; comida?: string }> };

/** Recetario: mis recetas, las de los menús de ejemplo y recomendaciones para el hogar (US6). */
export default async function RecipesPage({ searchParams }: Props) {
  const { supabase, user } = await requireUser();
  const { vista, comida } = await searchParams;
  const view = parseView(vista);
  const meal = MEALS.includes(comida as Meal) ? (comida as Meal) : null;
  const [recipes, profile] = await Promise.all([listSavedRecipes(supabase, user.id), getProfile(supabase, user.id)]);
  const advisor = advisorContextFrom(profile);

  return (
    <>
      <Header title="Recetas" />
      <RecipesTabs active={view} />
      {view === "explorar" ? <ExploreSection meal={meal} members={profile.members} advisor={advisor} /> : null}
      {view === "para-ti" ? <ForYouSection members={profile.members} advisor={advisor} saved={recipes} /> : null}
      {view === "mias" ? (
        <main className="flex flex-col gap-4 px-4 py-4">
          <div className="grid grid-cols-2 gap-2">
            <Link href="/recetas/nueva" className={buttonClasses("primario")}>
              <Plus aria-hidden className="size-5" /> Nueva receta
            </Link>
            <Link href="/recetas?vista=explorar" className={buttonClasses("secundario")}>
              <Compass aria-hidden className="size-5" /> Explorar
            </Link>
          </div>
          {recipes.length === 0 ? (
            <section className="flex flex-col items-center gap-3 py-8 text-center">
              <span className="flex size-16 animate-float items-center justify-center rounded-3xl bg-brand-gradient text-white shadow-lg">
                <BookOpen aria-hidden className="size-8" />
              </span>
              <h2 className="text-lg font-bold">Aún no tienes recetas</h2>
              <p className="text-sm text-neutral-600">
                Escribe las tuyas, guarda las de tu menú o elige entre las recetas de ejemplo y las recomendaciones «Para ti».
              </p>
            </section>
          ) : (
            <ul className="flex flex-col gap-3">
              {recipes.map((recipe, index) => (
                <li key={recipe.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
                  <RecipeCard recipe={recipe} />
                </li>
              ))}
            </ul>
          )}
        </main>
      ) : null}
    </>
  );
}
