import type { Metadata } from "next";
import Link from "next/link";
import { Archive, Plus, Shirt } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import { EmptyState } from "@/core/ui/EmptyState";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { MAX_ACTIVE_ITEMS } from "@/modules/wardrobe/catalog";
import { SubjectTabs } from "@/modules/wardrobe/components/SubjectTabs";
import { WardrobeFiltersForm } from "@/modules/wardrobe/components/WardrobeFiltersForm";
import { WardrobeGrid } from "@/modules/wardrobe/components/WardrobeGrid";
import { countActiveItems, getWardrobeItems, getWardrobeSubjects } from "@/modules/wardrobe/queries";
import { WardrobeFiltersSchema } from "@/modules/wardrobe/schemas";

export const metadata: Metadata = { title: "Ropa" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** SmartWardrobe (Nivel 1): guardarropa propio o de un tutelado, con filtros. Sin IA (D4). */
export default async function WardrobePage({ searchParams }: Props) {
  const { supabase, user } = await requireUser();
  const raw = await searchParams;
  const filters = WardrobeFiltersSchema.parse(
    Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])),
  );
  const subjects = await getWardrobeSubjects(supabase, user.id);
  const subject = subjects.find((entry) => entry.id === filters.sujeto) ?? subjects[0];

  if (!subject) {
    return (
      <>
        <Header title="Ropa" backHref="/perfil" />
        <main className="px-4 py-4">
          <EmptyState icon={Shirt} title="No encontramos tu perfil personal" description="Pide ayuda al administrador." />
        </main>
      </>
    );
  }

  const [items, active] = await Promise.all([
    getWardrobeItems(supabase, subject.id, filters),
    countActiveItems(supabase, subject.id),
  ]);
  const filtered = Boolean(filters.categoria || filters.color || filters.temporada || filters.ocasion);
  const full = active >= MAX_ACTIVE_ITEMS;

  return (
    <>
      <Header title="Ropa" backHref="/perfil" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <SubjectTabs subjects={subjects} activeId={subject.id} />
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-neutral-600">
            {active} de {MAX_ACTIVE_ITEMS} prendas activas
          </p>
          <Link href={filters.archivadas ? `/ropa?sujeto=${subject.id}` : `/ropa?sujeto=${subject.id}&archivadas=1`}
            className={buttonClasses("fantasma", "text-sm")}>
            <Archive aria-hidden className="size-4" /> {filters.archivadas ? "Ver activas" : "Archivadas"}
          </Link>
        </div>
        {!filters.archivadas ? (
          full ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Llegaste al límite de {MAX_ACTIVE_ITEMS} prendas activas. Archiva o elimina alguna para agregar otra.
            </p>
          ) : (
            <Link href={`/ropa/nueva?sujeto=${subject.id}`} className={buttonClasses("primario")}>
              <Plus aria-hidden className="size-5" /> Agregar prenda
            </Link>
          )
        ) : null}
        <WardrobeFiltersForm subjectId={subject.id} filters={filters} />
        {items.length > 0 ? (
          <WardrobeGrid items={items} />
        ) : (
          <EmptyState icon={Shirt}
            title={filtered ? "Ninguna prenda con esos filtros" : filters.archivadas ? "No hay prendas archivadas" : "Tu guardarropa está vacío"}
            description={filtered || filters.archivadas ? undefined : "Agrega tus prendas con o sin foto para saber qué tienes sin abrir el clóset."} />
        )}
        <p className="text-xs text-neutral-500">
          Solo tú y los tutores de cada integrante ven este guardarropa. Las fotos se guardan en privado y no se envían a ninguna IA.
        </p>
      </main>
    </>
  );
}
