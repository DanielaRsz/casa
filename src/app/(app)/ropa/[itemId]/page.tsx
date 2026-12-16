import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { ItemActions } from "@/modules/wardrobe/components/ItemActions";
import { WardrobeItemForm } from "@/modules/wardrobe/components/WardrobeItemForm";
import { getWardrobeItem, getWardrobeSubjects } from "@/modules/wardrobe/queries";

export const metadata: Metadata = { title: "Prenda" };

type Props = { params: Promise<{ itemId: string }> };

/** Ficha de una prenda: editar, archivar o eliminar. La RLS solo la muestra al sujeto y sus tutores. */
export default async function WardrobeItemPage({ params }: Props) {
  const { itemId } = await params;
  const { supabase, user } = await requireUser();
  const item = await getWardrobeItem(supabase, itemId);
  if (!item) {
    notFound();
  }
  const subjects = await getWardrobeSubjects(supabase, user.id);
  const subject = subjects.find((entry) => entry.id === item.subjectId);

  return (
    <>
      <Header title="Prenda" backHref={`/ropa?sujeto=${item.subjectId}${item.archived ? "&archivadas=1" : ""}`} />
      <main className="flex flex-col gap-4 px-4 py-4">
        {subject ? (
          <p className="text-sm text-neutral-600">
            Guardarropa de <strong>{subject.label}</strong>{item.archived ? " · archivada" : ""}
          </p>
        ) : null}
        <WardrobeItemForm mode="edit" subjectId={item.subjectId} item={item} />
        <ItemActions id={item.id} name={item.name} subjectId={item.subjectId} archived={item.archived} />
      </main>
    </>
  );
}
