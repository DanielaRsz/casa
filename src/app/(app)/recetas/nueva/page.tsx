import type { Metadata } from "next";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { getProfile } from "@/modules/profile/queries";
import { ManualRecipeForm } from "@/modules/recipes/components/ManualRecipeForm";

export const metadata: Metadata = { title: "Nueva receta" };

/** Alta de una receta propia con sus ingredientes y pasos. */
export default async function NewRecipePage() {
  const { supabase, user } = await requireUser();
  const profile = await getProfile(supabase, user.id);
  return (
    <>
      <Header title="Nueva receta" backHref="/recetas" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <p className="text-sm text-neutral-600">
          Escribe tu receta: calculamos su nutrición con nuestro catálogo y, al guardarla, te decimos cuánto debe servirse cada quien.
        </p>
        <ManualRecipeForm defaultServings={Math.min(Math.max(profile.householdSize ?? 1, 1), 8)} />
      </main>
    </>
  );
}
