import { z } from "zod";
import {
  BRAND_MAX,
  CATEGORIES,
  COLORS,
  MAX_COLORS,
  NAME_MAX,
  NOTES_MAX,
  OCCASIONS,
  PHOTO_MAX_BYTES,
  SEASONS,
  SIZE_MAX,
  type Category,
  type Occasion,
  type Season,
  type WardrobeColor,
} from "./catalog";

/** Texto opcional: recortado; vacío → null. */
const optionalText = (max: number, label: string) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => (value ?? "").trim())
    .pipe(z.string().max(max, { error: `${label}: máximo ${max} caracteres.` }))
    .transform((value) => (value === "" ? null : value));

/** Lista de un catálogo cerrado, sin duplicados (se conserva el orden). */
const catalogList = <T extends readonly [string, ...string[]]>(values: T, max: number, label: string) =>
  z
    .array(z.enum(values, { error: `${label}: elige una opción de la lista.` }))
    .default([])
    .transform((items) => [...new Set(items)])
    .pipe(z.array(z.enum(values)).max(max, { error: `${label}: máximo ${max}.` }));

/** Ficha de una prenda (sin sujeto ni foto). */
export const WardrobeFieldsSchema = z.object({
  name: z
    .string({ error: "Escribe un nombre." })
    .trim()
    .min(1, { error: "Escribe un nombre." })
    .max(NAME_MAX, { error: `Nombre: máximo ${NAME_MAX} caracteres.` }),
  category: z.enum(CATEGORIES, { error: "Elige una categoría." }),
  colors: catalogList(COLORS, MAX_COLORS, "Colores"),
  seasons: catalogList(SEASONS, SEASONS.length, "Temporadas"),
  occasions: catalogList(OCCASIONS, OCCASIONS.length, "Ocasiones"),
  size: optionalText(SIZE_MAX, "Talla"),
  brand: optionalText(BRAND_MAX, "Marca"),
  notes: optionalText(NOTES_MAX, "Notas"),
});
export type WardrobeFields = z.output<typeof WardrobeFieldsSchema>;
export type WardrobeFieldsInput = z.input<typeof WardrobeFieldsSchema>;

export const CreateWardrobeItemSchema = WardrobeFieldsSchema.extend({ subjectId: z.uuid() });
export const UpdateWardrobeItemSchema = WardrobeFieldsSchema.extend({
  id: z.uuid(),
  /** Quitar la foto actual (si no se manda otra). */
  removePhoto: z.boolean().default(false),
});
export const WardrobeItemIdSchema = z.object({ id: z.uuid() });
export const ArchiveWardrobeItemSchema = z.object({ id: z.uuid(), archived: z.boolean() });

/** Foto de la prenda: JPEG (comprimido en el navegador) de hasta 900 KB. */
export function validatePhoto(photo: unknown): { ok: true; photo: Blob | null } | { ok: false; message: string } {
  if (photo === null || photo === undefined || photo === "") {
    return { ok: true, photo: null };
  }
  if (!(photo instanceof Blob) || photo.size === 0) {
    return { ok: false, message: "No pudimos leer la foto. Intenta con otra." };
  }
  if (photo.type !== "image/jpeg") {
    return { ok: false, message: "La foto debe ser JPG." };
  }
  if (photo.size > PHOTO_MAX_BYTES) {
    return { ok: false, message: "La foto es demasiado pesada. Recórtala o usa otra." };
  }
  return { ok: true, photo };
}

/** ¿Los bytes empiezan como un JPEG (FF D8 FF)? El tipo declarado por el navegador no basta. */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** Filtros de la lista (query string de /ropa). Valores desconocidos se ignoran. */
export const WardrobeFiltersSchema = z.object({
  sujeto: z.uuid().optional().catch(undefined),
  categoria: z.enum(CATEGORIES).optional().catch(undefined),
  color: z.enum(COLORS).optional().catch(undefined),
  temporada: z.enum(SEASONS).optional().catch(undefined),
  ocasion: z.enum(OCCASIONS).optional().catch(undefined),
  archivadas: z
    .string()
    .optional()
    .catch(undefined)
    .transform((value) => value === "1"),
});
export type WardrobeFilters = z.output<typeof WardrobeFiltersSchema>;

/** Prenda tal como la usa la interfaz. */
export type WardrobeItem = {
  id: string;
  subjectId: string;
  name: string;
  category: Category;
  colors: WardrobeColor[];
  seasons: Season[];
  occasions: Occasion[];
  size: string | null;
  brand: string | null;
  notes: string | null;
  photoPath: string | null;
  /** URL firmada (1 h) de la foto, si tiene. */
  photoUrl: string | null;
  archived: boolean;
};

/** Sujeto cuyo guardarropa puede ver la cuenta: el propio y sus tutelados. */
export type WardrobeSubject = { id: string; label: string; self: boolean };
