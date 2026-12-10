import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { slugify } from "@/modules/recipes/lib/explore";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { AdoptSampleForm } from "@/modules/menu/components/AdoptSampleForm";
import { NutritionFacts, NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { SampleStatus } from "@/modules/menu/components/SampleStatus";
import { getActiveMenu } from "@/modules/menu/queries";
import { averageDayNutrition } from "@/modules/menu/samples/build";
import { findSampleMenu } from "@/modules/menu/samples/data";
import { loadSamplePreviews } from "@/modules/menu/samples/load-preview";
import { MEAL_LABEL, MEALS } from "@/modules/menu/schemas";
import { addDays, mexicoCityToday } from "@/core/dates";

export const metadata: Metadata = { title: "Menú de ejemplo" };

/** Detalle de un menú de muestra: sus platillos, nutrición y el botón para usarlo. */
export default async function SampleMenuPage({ params }: PageProps<"/menu/ejemplos/[sampleId]">) {
  const { sampleId } = await params;
  const sample = findSampleMenu(sampleId);
  if (!sample) {
    notFound();
  }
  const { supabase, user } = await requireUser();
  const today = mexicoCityToday();
  const [previews, active] = await Promise.all([
    loadSamplePreviews(supabase, user.id, [sample], today, today),
    getActiveMenu(supabase, user.id),
  ]);
  const preview = previews?.get(sample.id);

  return (
    <>
      <Header title={sample.title} backHref="/recetas?vista=explorar" />
      <main className="flex flex-col gap-5 px-4 py-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-neutral-600">{sample.description}</p>
          <SampleStatus preview={preview} />
        </div>
        <NutritionFacts nutrition={averageDayNutrition(sample)} title="Promedio al día por persona"
          note="Valores aproximados. Cada platillo se repite 3 veces en la quincena." />

        {MEALS.map((meal) => (
          <section key={meal} aria-label={MEAL_LABEL[meal]} className="flex flex-col gap-2">
            <h2 className="text-base font-semibold">{MEAL_LABEL[meal]}</h2>
            <ul className="flex flex-col gap-2">
              {sample[meal].map((dish) => (
                <li key={dish.name}>
                  <Link href={`/recetas/explorar/${slugify(dish.name)}`} className="card pressable flex flex-col gap-1.5 p-3">
                    <span className="font-semibold">{dish.name}</span>
                    <NutritionInline nutrition={dish.nutrition} />
                    <span className="text-xs text-neutral-500">{dish.ingredients.map(([name]) => name).join(", ")}</span>
                    <span className="text-xs font-semibold text-brand">Ver receta y porciones →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <AdoptSampleForm sampleId={sample.id} today={today} maxDate={addDays(today, 30)}
          hasActiveMenu={active !== null} blocked={(preview?.conflicts.length ?? 0) > 0} />
      </main>
    </>
  );
}
