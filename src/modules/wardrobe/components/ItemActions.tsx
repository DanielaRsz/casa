"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { archiveWardrobeItem, deleteWardrobeItem } from "../actions";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { id: string; name: string; subjectId: string; archived: boolean };

/** Archivar o restaurar y eliminar (con su foto) una prenda. */
export function ItemActions({ id, name, subjectId, archived }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleArchive() {
    setPending(true);
    setError(null);
    const result = await archiveWardrobeItem({ id, archived: !archived });
    setPending(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    router.push(`/ropa?sujeto=${subjectId}${archived ? "" : "&archivadas=1"}`);
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-3">
      <Button variant="secundario" onClick={() => void toggleArchive()} pending={pending}>
        {archived ? <ArchiveRestore aria-hidden className="size-5" /> : <Archive aria-hidden className="size-5" />}
        {archived ? "Restaurar a mi guardarropa" : "Archivar (ya no la uso)"}
      </Button>
      <ConfirmDialog
        triggerLabel={
          <>
            <Trash2 aria-hidden className="size-5" /> Eliminar
          </>
        }
        triggerVariant="peligro"
        variant="peligro"
        title="¿Eliminar esta prenda?"
        description={`«${name}» y su foto se borrarán para siempre.`}
        confirmLabel="Eliminar"
        onConfirm={async () => {
          const result = await deleteWardrobeItem({ id });
          if (!result.ok) {
            setError(result.error.message);
            return;
          }
          router.push(`/ropa?sujeto=${subjectId}`);
          router.refresh();
        }}
      />
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </section>
  );
}
