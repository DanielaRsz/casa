"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth/guards";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { getHouseholdId } from "@/modules/household/scope";
import { getProfile } from "./queries";
import { ProfileSchema, type Profile } from "./schemas";

/**
 * Guarda las preferencias, el presupuesto y el número de personas del hogar (FR-012) y los
 * integrantes con sus datos personales (LIFE OS, Fase 3: `save_household_members`).
 * Devuelve el perfil guardado, con los identificadores definitivos de los integrantes.
 */
export async function updateProfile(input: unknown): Promise<ActionResult<Profile>> {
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
  const saved = await supabase.rpc("save_household_members", { p_household_id: householdId, p_members: data.members });
  if (saved.error?.code === "PGRST202") {
    return fail("ERROR_INESPERADO", {
      message: "Falta aplicar en Supabase la migración 20261213000000_datos_personales.sql.",
    });
  }
  if (saved.error) {
    return fail("ERROR_INESPERADO");
  }

  revalidatePath("/perfil");
  revalidatePath("/");
  revalidatePath("/menu/generar");
  revalidatePath("/alacena");
  return ok(await getProfile(supabase, user.id));
}
