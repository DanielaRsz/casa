import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { WardrobeItemForm } from "@/modules/wardrobe/components/WardrobeItemForm";
import { getWardrobeSubjects } from "@/modules/wardrobe/queries";

export const metadata: Metadata = { title: "Nueva prenda" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Alta de una prenda en el guardarropa propio o en el de un tutelado. */
export default async function NewWardrobeItemPage({ searchParams }: Props) {
  const { supabase, user } = await requireUser();
  const { sujeto } = await searchParams;
  const subjects = await getWardrobeSubjects(supabase, user.id);
  const subject = subjects.find((entry) => entry.id === sujeto) ?? subjects[0];
  if (!subject) {
    redirect("/ropa");
  }

  return (
    <>
      <Header title="Nueva prenda" backHref={`/ropa?sujeto=${subject.id}`} />
      <main className="flex flex-col gap-4 px-4 py-4">
        <p className="text-sm text-neutral-600">
          Guardarropa de <strong>{subject.label}</strong>. La foto es opcional; el color se sugiere en tu teléfono, sin IA.
        </p>
        <WardrobeItemForm mode="create" subjectId={subject.id} />
      </main>
    </>
  );
}
