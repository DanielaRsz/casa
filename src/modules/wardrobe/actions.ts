"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireUser } from "@/modules/auth/guards";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { MAX_ACTIVE_ITEMS, photoPath, WARDROBE_BUCKET } from "./catalog";
import { purgeOrphanWardrobePhotos } from "./cleanup";
import {
  ArchiveWardrobeItemSchema,
  CreateWardrobeItemSchema,
  isJpeg,
  UpdateWardrobeItemSchema,
  validatePhoto,
  WardrobeItemIdSchema,
  type WardrobeFields,
} from "./schemas";

// SmartWardrobe (D8): todas las escrituras usan la sesión del usuario; la RLS directa con
// can_access_subject() decide si puede tocar el guardarropa de ese sujeto. Sin IA (D4).

const LIMIT_MESSAGE = `Llegaste al límite de ${MAX_ACTIVE_ITEMS} prendas activas. Archiva o elimina alguna antes de agregar otra.`;
const PHOTO_FAILED = "No pudimos guardar la foto. Intenta de nuevo.";

function dbError<T>(error: PostgrestError): ActionResult<T> {
  if (error.message.includes("LIMITE_PRENDAS")) {
    return fail("VALIDACION", { message: LIMIT_MESSAGE });
  }
  if (error.code === "42501") {
    return fail("PROHIBIDO");
  }
  if (error.code === "23514") {
    return fail("VALIDACION");
  }
  return fail("ERROR_INESPERADO");
}

function revalidateWardrobe(id?: string) {
  revalidatePath("/ropa");
  if (id) revalidatePath(`/ropa/${id}`);
}

function columns(fields: WardrobeFields) {
  return {
    name: fields.name,
    category: fields.category,
    colors: fields.colors,
    seasons: fields.seasons,
    occasions: fields.occasions,
    size: fields.size,
    brand: fields.brand,
    notes: fields.notes,
  };
}

/** Lee `data` (JSON de la ficha) y `photo` (JPEG opcional) del FormData. */
function readForm(formData: FormData): { data: unknown; photo: unknown } {
  const raw = formData.get("data");
  let data: unknown = null;
  try {
    data = typeof raw === "string" ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return { data, photo: formData.get("photo") };
}

/** Sube la foto a '<subject_id>/<item_id>.jpg' con la sesión del usuario (políticas de Storage). */
async function uploadPhoto(supabase: SupabaseServerClient, subjectId: string, itemId: string, photo: Blob): Promise<string | null> {
  const bytes = new Uint8Array(await photo.arrayBuffer());
  if (!isJpeg(bytes)) {
    return null;
  }
  const path = photoPath(subjectId, itemId);
  const { error } = await supabase.storage
    .from(WARDROBE_BUCKET)
    .upload(path, bytes, { contentType: "image/jpeg", upsert: true, cacheControl: "3600" });
  return error ? null : path;
}

/** Alta de una prenda del propio guardarropa o del de un tutelado, con foto opcional. */
export async function createWardrobeItem(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  const { data, photo } = readForm(formData);
  const parsed = CreateWardrobeItemSchema.safeParse(data);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const checkedPhoto = validatePhoto(photo);
  if (!checkedPhoto.ok) {
    return fail("VALIDACION", { message: checkedPhoto.message });
  }

  const inserted = await supabase
    .from("wardrobe_items")
    .insert({ subject_id: parsed.data.subjectId, ...columns(parsed.data) })
    .select("id, subject_id")
    .single();
  if (inserted.error) {
    return dbError(inserted.error);
  }
  const { id, subject_id: subjectId } = inserted.data as { id: string; subject_id: string };

  if (checkedPhoto.photo) {
    const path = await uploadPhoto(supabase, subjectId, id, checkedPhoto.photo);
    const linked = path
      ? await supabase.from("wardrobe_items").update({ photo_path: path }).eq("id", id)
      : { error: true };
    if (linked.error) {
      // Sin foto no se deja una prenda a medias: se deshace el alta y se limpia lo subido.
      await supabase.from("wardrobe_items").delete().eq("id", id);
      await purgeOrphanWardrobePhotos();
      return fail("ERROR_INESPERADO", { message: PHOTO_FAILED });
    }
  }

  revalidateWardrobe();
  return ok({ id });
}

/** Edita la ficha; con `photo` reemplaza la foto y con `removePhoto` la quita. */
export async function updateWardrobeItem(formData: FormData): Promise<ActionResult<{ id: string }>> {
  const { supabase } = await requireUser();
  const { data, photo } = readForm(formData);
  const parsed = UpdateWardrobeItemSchema.safeParse(data);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const checkedPhoto = validatePhoto(photo);
  if (!checkedPhoto.ok) {
    return fail("VALIDACION", { message: checkedPhoto.message });
  }

  const current = await supabase
    .from("wardrobe_items")
    .select("id, subject_id, photo_path")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (current.error) {
    return dbError(current.error);
  }
  if (!current.data) {
    return fail("NO_ENCONTRADO");
  }
  const { id, subject_id: subjectId, photo_path: oldPath } = current.data as {
    id: string;
    subject_id: string;
    photo_path: string | null;
  };

  let nextPath = oldPath;
  if (checkedPhoto.photo) {
    nextPath = await uploadPhoto(supabase, subjectId, id, checkedPhoto.photo);
    if (!nextPath) {
      return fail("ERROR_INESPERADO", { message: PHOTO_FAILED });
    }
  } else if (parsed.data.removePhoto) {
    nextPath = null;
  }

  const updated = await supabase
    .from("wardrobe_items")
    .update({ ...columns(parsed.data), photo_path: nextPath })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (updated.error) {
    return dbError(updated.error);
  }
  if (!updated.data) {
    return fail("NO_ENCONTRADO");
  }
  if (oldPath && nextPath === null) {
    const removed = await supabase.storage.from(WARDROBE_BUCKET).remove([oldPath]);
    if (removed.error || (removed.data ?? []).length === 0) {
      await purgeOrphanWardrobePhotos();
    }
  }

  revalidateWardrobe(id);
  return ok({ id });
}

/** Archiva (sale de la lista y del tope de 300) o restaura una prenda. */
export async function archiveWardrobeItem(input: unknown): Promise<ActionResult<null>> {
  const { supabase } = await requireUser();
  const parsed = ArchiveWardrobeItemSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { data, error } = await supabase
    .from("wardrobe_items")
    .update({ archived_at: parsed.data.archived ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .select("id")
    .maybeSingle();
  if (error) {
    return dbError(error);
  }
  if (!data) {
    return fail("NO_ENCONTRADO");
  }
  revalidateWardrobe(parsed.data.id);
  return ok(null);
}

/** Elimina la prenda y su foto. Si la foto no se pudo borrar, la limpieza de huérfanas la quita. */
export async function deleteWardrobeItem(input: unknown): Promise<ActionResult<{ subjectId: string }>> {
  const { supabase } = await requireUser();
  const parsed = WardrobeItemIdSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { data, error } = await supabase
    .from("wardrobe_items")
    .delete()
    .eq("id", parsed.data.id)
    .select("subject_id, photo_path")
    .maybeSingle();
  if (error) {
    return dbError(error);
  }
  if (!data) {
    return fail("NO_ENCONTRADO");
  }
  const { subject_id: subjectId, photo_path: path } = data as { subject_id: string; photo_path: string | null };
  if (path) {
    const removed = await supabase.storage.from(WARDROBE_BUCKET).remove([path]);
    if (removed.error || (removed.data ?? []).length === 0) {
      await purgeOrphanWardrobePhotos();
    }
  }
  revalidateWardrobe();
  return ok({ subjectId });
}
