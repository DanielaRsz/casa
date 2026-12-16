import "server-only";
import { z } from "zod";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { CATEGORIES, COLORS, OCCASIONS, SEASONS, SIGNED_URL_SECONDS, WARDROBE_BUCKET } from "./catalog";
import type { WardrobeFilters, WardrobeItem, WardrobeSubject } from "./schemas";

// Todas las lecturas usan el cliente del usuario: la RLS (can_access_subject) decide qué ve.

const SubjectRowSchema = z.object({
  id: z.string(),
  kind: z.enum(["account", "dependent"]),
  account_id: z.string().nullable(),
  display_name: z.string().nullable(),
});

/**
 * Sujetos cuyo guardarropa ve la cuenta: el propio («Yo») y los dependientes que tutela. Nunca el
 * de otro adulto (la RLS de personal_subjects tampoco lo devuelve).
 */
export async function getWardrobeSubjects(supabase: SupabaseServerClient, userId: string): Promise<WardrobeSubject[]> {
  const { data, error } = await supabase.from("personal_subjects").select("id, kind, account_id, display_name");
  if (error) {
    throw new Error("No se pudo leer a los integrantes.");
  }
  const rows = z.array(SubjectRowSchema).parse(data);
  const own = rows.find((row) => row.kind === "account" && row.account_id === userId);
  const dependents = rows
    .filter((row) => row.kind === "dependent")
    .map((row) => ({ id: row.id, label: row.display_name ?? "Sin nombre", self: false }))
    .sort((a, b) => a.label.localeCompare(b.label, "es-MX"));
  return [
    ...(own ? [{ id: own.id, label: own.display_name ? `Yo (${own.display_name})` : "Yo", self: true }] : []),
    ...dependents,
  ];
}

const ItemRowSchema = z.object({
  id: z.string(),
  subject_id: z.string(),
  name: z.string(),
  category: z.enum(CATEGORIES),
  colors: z.array(z.enum(COLORS)),
  seasons: z.array(z.enum(SEASONS)),
  occasions: z.array(z.enum(OCCASIONS)),
  size: z.string().nullable(),
  brand: z.string().nullable(),
  notes: z.string().nullable(),
  photo_path: z.string().nullable(),
  archived_at: z.string().nullable(),
});
type ItemRow = z.infer<typeof ItemRowSchema>;

const ITEM_COLUMNS = "id, subject_id, name, category, colors, seasons, occasions, size, brand, notes, photo_path, archived_at";

/** URL firmadas (1 h) de las fotos; una sola llamada a Storage para toda la lista. */
async function signPhotos(supabase: SupabaseServerClient, paths: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (paths.length === 0) {
    return urls;
  }
  const { data } = await supabase.storage.from(WARDROBE_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl && !entry.error) {
      urls.set(entry.path, entry.signedUrl);
    }
  }
  return urls;
}

function toItem(row: ItemRow, urls: Map<string, string>): WardrobeItem {
  return {
    id: row.id,
    subjectId: row.subject_id,
    name: row.name,
    category: row.category,
    colors: row.colors,
    seasons: row.seasons,
    occasions: row.occasions,
    size: row.size,
    brand: row.brand,
    notes: row.notes,
    photoPath: row.photo_path,
    photoUrl: row.photo_path ? (urls.get(row.photo_path) ?? null) : null,
    archived: row.archived_at !== null,
  };
}

/** Prendas de un sujeto con los filtros de la lista, de la más reciente a la más antigua. */
export async function getWardrobeItems(
  supabase: SupabaseServerClient,
  subjectId: string,
  filters: Omit<WardrobeFilters, "sujeto">,
): Promise<WardrobeItem[]> {
  let query = supabase.from("wardrobe_items").select(ITEM_COLUMNS).eq("subject_id", subjectId);
  query = filters.archivadas ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (filters.categoria) query = query.eq("category", filters.categoria);
  if (filters.color) query = query.contains("colors", [filters.color]);
  if (filters.temporada) query = query.overlaps("seasons", [filters.temporada, "todo"]);
  if (filters.ocasion) query = query.contains("occasions", [filters.ocasion]);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) {
    throw new Error("No se pudo leer el guardarropa.");
  }
  const rows = z.array(ItemRowSchema).parse(data);
  const urls = await signPhotos(supabase, rows.flatMap((row) => (row.photo_path ? [row.photo_path] : [])));
  return rows.map((row) => toItem(row, urls));
}

/** Cuántas prendas activas tiene el sujeto (para mostrar el tope de 300). */
export async function countActiveItems(supabase: SupabaseServerClient, subjectId: string): Promise<number> {
  const { count, error } = await supabase
    .from("wardrobe_items")
    .select("id", { count: "exact", head: true })
    .eq("subject_id", subjectId)
    .is("archived_at", null);
  if (error) {
    throw new Error("No se pudo contar el guardarropa.");
  }
  return count ?? 0;
}

/** Una prenda (o null si no existe o la RLS no la deja ver). */
export async function getWardrobeItem(supabase: SupabaseServerClient, id: string): Promise<WardrobeItem | null> {
  if (!z.uuid().safeParse(id).success) {
    return null;
  }
  const { data, error } = await supabase.from("wardrobe_items").select(ITEM_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    throw new Error("No se pudo leer la prenda.");
  }
  if (!data) {
    return null;
  }
  const row = ItemRowSchema.parse(data);
  const urls = await signPhotos(supabase, row.photo_path ? [row.photo_path] : []);
  return toItem(row, urls);
}
