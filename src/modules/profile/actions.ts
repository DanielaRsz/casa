"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth/guards";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { getHouseholdId } from "@/modules/household/scope";
import { purgeOrphanWardrobePhotos } from "@/modules/wardrobe/cleanup";
import { getProfile } from "./queries";
import { ProfileSchema, type Profile } from "./schemas";
import { z } from "zod";

/** Integrantes cuyo peso no se editó en el formulario: se conserva el peso vigente (Body Architect). */
const KeepWeightIdsSchema = z.array(z.string().max(40)).max(8).catch([]);

/**
 * Guarda las preferencias, el presupuesto y el número de personas del hogar (FR-012) y los
 * integrantes con sus datos personales (LIFE OS, Fase 3: `save_household_members`).
 * Devuelve el perfil guardado, con los identificadores definitivos de los integrantes.
 */
export async function updateProfile(input: unknown, keepWeightIds: unknown = []): Promise<ActionResult<Profile>> {
  const { supabase, user } = await requireUser();
  const parsed = ProfileSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const data = parsed.data;

  const householdId = await getHouseholdId(supabase, user.id);
  if (!householdId) {
    return fail("ERROR_INESPERADO", { message: "Tu cuenta no tiene un hogar. Pide ayuda al administrador." });
  }
  const { error } = await supabase
    .from("preference_profiles")
    .update({
      favorite_dishes: data.favoriteDishes,
      disliked_ingredients: data.dislikedIngredients,
      restrictions: data.restrictions,
      budget_cents: data.budgetCents,
      household_size: data.householdSize,
    })
    .eq("household_id", householdId);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  // Si el peso no se tocó en el formulario, vale el vigente: pudo registrarse otro en /cuerpo
  // mientras esta pantalla estaba abierta, y no debe pisarse con el valor viejo.
  const keep = new Set(KeepWeightIdsSchema.parse(keepWeightIds));
  let members = data.members;
  if (keep.size > 0) {
    const current = await supabase.rpc("list_household_members", { p_household_id: householdId });
    const weights = new Map(
      ((current.data ?? []) as { id: string; weightKg?: number }[]).map((member) => [member.id, member.weightKg ?? null]),
    );
    members = members.map((member) =>
      keep.has(member.id) && weights.has(member.id) ? { ...member, weightKg: weights.get(member.id) ?? null } : member,
    );
  }
  const saved = await supabase.rpc("save_household_members", { p_household_id: householdId, p_members: members });
  if (saved.error?.code === "PGRST202") {
    return fail("ERROR_INESPERADO", {
      message: "Falta aplicar en Supabase la migración 20261213000000_datos_personales.sql.",
    });
  }
  if (saved.error) {
    return fail("ERROR_INESPERADO");
  }
  // Quitar a un dependiente borra sus prendas en cascada; sus fotos de Storage se borran aquí.
  await purgeOrphanWardrobePhotos();

  revalidatePath("/perfil");
  revalidatePath("/");
  revalidatePath("/menu/generar");
  revalidatePath("/alacena");
  return ok(await getProfile(supabase, user.id));
}
