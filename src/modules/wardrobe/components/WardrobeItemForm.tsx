"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import type { FieldErrors } from "@/core/result";
import { BRAND_MAX, NAME_MAX, NOTES_MAX, SIZE_MAX, type Category, type Occasion, type Season, type WardrobeColor } from "../catalog";
import { createWardrobeItem, updateWardrobeItem } from "../actions";
import type { WardrobeItem } from "../schemas";
import { CatalogFields } from "./CatalogFields";
import { PhotoField, type PhotoState } from "./PhotoField";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props =
  | { mode: "create"; subjectId: string; item?: undefined }
  | { mode: "edit"; subjectId: string; item: WardrobeItem };

/** Alta y edición de una prenda: catálogos cerrados, foto opcional y color sugerido sin IA. */
export function WardrobeItemForm({ mode, subjectId, item }: Props) {
  const router = useRouter();
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState<Category | null>(item?.category ?? null);
  const [colors, setColors] = useState<WardrobeColor[]>(item?.colors ?? []);
  const [seasons, setSeasons] = useState<Season[]>(item?.seasons ?? []);
  const [occasions, setOccasions] = useState<Occasion[]>(item?.occasions ?? []);
  const [size, setSize] = useState(item?.size ?? "");
  const [brand, setBrand] = useState(item?.brand ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [photo, setPhoto] = useState<PhotoState>(item?.photoPath ? { kind: "existing", url: item.photoUrl } : { kind: "none" });
  const [suggested, setSuggested] = useState<WardrobeColor | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    const fields = { name, category, colors, seasons, occasions, size, brand, notes };
    const formData = new FormData();
    formData.set(
      "data",
      JSON.stringify(
        mode === "create"
          ? { ...fields, subjectId }
          : { ...fields, id: item.id, removePhoto: Boolean(item.photoPath) && photo.kind === "none" },
      ),
    );
    if (photo.kind === "new") {
      formData.set("photo", photo.blob, "prenda.jpg");
    }
    try {
      const result = mode === "create" ? await createWardrobeItem(formData) : await updateWardrobeItem(formData);
      if (!result.ok) {
        setError(result.error.message);
        setFieldErrors(result.error.fieldErrors ?? {});
        return;
      }
      router.push(`/ropa?sujeto=${subjectId}`);
      router.refresh();
    } catch {
      setError("No pudimos guardar la prenda. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setPending(false);
    }
  }

  const fieldError = (key: string) => fieldErrors[key]?.[0];

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-5" noValidate>
      <section className="card flex flex-col gap-4 p-4">
        <PhotoField value={photo} onChange={setPhoto} onColorSuggested={setSuggested} disabled={pending} />
      </section>

      <section className="card flex flex-col gap-4 p-4">
        <Field label="Nombre" name="name" value={name} onChange={(event) => setName(event.target.value)}
          maxLength={NAME_MAX} placeholder="Ej. Playera blanca de algodón" error={fieldError("name")}
          hint="Describe la prenda, no a la persona." required />

        <CatalogFields category={category} onCategory={setCategory} colors={colors} onColors={setColors}
          seasons={seasons} onSeasons={setSeasons} occasions={occasions} onOccasions={setOccasions}
          suggested={suggested} fieldError={fieldError} />
      </section>

      <section className="card flex flex-col gap-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Talla (opcional)" name="size" value={size} onChange={(event) => setSize(event.target.value)}
            maxLength={SIZE_MAX} placeholder="Ej. M, 28, 6 años" error={fieldError("size")} />
          <Field label="Marca (opcional)" name="brand" value={brand} onChange={(event) => setBrand(event.target.value)}
            maxLength={BRAND_MAX} error={fieldError("brand")} />
        </div>
        <Field multiline label="Notas (opcional)" name="notes" value={notes} onChange={(event) => setNotes(event.target.value)}
          maxLength={NOTES_MAX} rows={2} error={fieldError("notes")} />
      </section>

      <ErrorDialog error={error} onClose={() => setError(null)} />
      <Button type="submit" pending={pending}>
        <Save aria-hidden className="size-5" /> {mode === "create" ? "Guardar prenda" : "Guardar cambios"}
      </Button>
    </form>
  );
}
