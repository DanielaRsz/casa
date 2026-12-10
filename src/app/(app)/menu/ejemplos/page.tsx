import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { NutritionInline } from "@/modules/menu/components/NutritionFacts";
import { SampleStatus } from "@/modules/menu/components/SampleStatus";
import { averageDayNutrition } from "@/modules/menu/samples/build";
import { SAMPLE_MENUS } from "@/modules/menu/samples/data";
import { loadSamplePreviews } from "@/modules/menu/samples/load-preview";
import { mexicoCityToday } from "@/core/dates";

export const metadata: Metadata = { title: "Menús de ejemplo" };

/** Menús de muestra listos para usar, sin gastar IA. */
export default async function SampleMenusPage() {
  const { supabase, user } = await requireUser();
  const today = mexicoCityToday();
  const previews = await loadSamplePreviews(supabase, user.id, SAMPLE_MENUS, today, today);

  return (
    <>
      <Header title="Menús de ejemplo" backHref="/menu/generar" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <p className="text-sm text-neutral-600">
          Menús de 15 días ya armados. Se ajustan a tu número de personas, aprovechan tu alacena y no usan la IA.
        </p>
        <ul className="flex flex-col gap-3">
          {SAMPLE_MENUS.map((sample) => (
            <li key={sample.id}>
              <Link
                href={`/menu/ejemplos/${sample.id}`}
                className="card pressable flex items-center gap-3 p-4"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <h2 className="font-semibold">{sample.title}</h2>
                  <p className="text-sm text-neutral-600">{sample.description}</p>
                  <div>
                    <p className="text-xs text-neutral-500">Promedio al día por persona</p>
                    <NutritionInline nutrition={averageDayNutrition(sample)} />
                  </div>
                  <SampleStatus preview={previews?.get(sample.id)} />
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-neutral-400" />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
