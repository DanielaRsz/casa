import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { getHouseholdId } from "@/modules/household/scope";
import { householdConditions, mergeTastes, parseMembers, type HouseholdMember } from "@/modules/household/members";
import type { Profile } from "./schemas";

type ProfileRow = {
  favorite_dishes: string[] | null;
  disliked_ingredients: string[] | null;
  restrictions: string[] | null;
  budget_cents: number | null;
  household_size: number | null;
};

const PROFILE_COLUMNS = "favorite_dishes, disliked_ingredients, restrictions, budget_cents, household_size";

/**
 * Perfil combinado: los datos domésticos de `preference_profiles` y los integrantes (datos
 * personales de la Fase 3 de LIFE OS) que quien consulta puede ver.
 */
export function toProfile(row: ProfileRow | null, members: HouseholdMember[] = []): Profile {
  return {
    // Las columnas guardan lo de todo el hogar; aquí se suma lo de cada integrante.
    favoriteDishes: mergeTastes(row?.favorite_dishes ?? [], members, "likes"),
    dislikedIngredients: mergeTastes(row?.disliked_ingredients ?? [], members, "dislikes"),
    restrictions: mergeTastes(row?.restrictions ?? [], members, "restrictions"),
    budgetCents: row?.budget_cents ?? null,
    householdSize: members.length > 0 ? members.length : (row?.household_size ?? null),
    healthConditions: householdConditions(members),
    members,
  };
}

/**
 * Integrantes del hogar que RLS deja ver a quien consulta: su propia persona («Soy yo») y los
 * dependientes que tutela. El `owner` sin tutela y el superadministrador no ven ninguno (D3).
 */
export async function getHouseholdMembers(supabase: SupabaseServerClient, householdId: string): Promise<HouseholdMember[]> {
  const { data, error } = await supabase.rpc("list_household_members", { p_household_id: householdId });
  if (error) {
    throw new Error("No se pudieron leer los integrantes.");
  }
  return parseMembers(data);
}

/**
 * Perfil del hogar de `userId` (LIFE OS, Fase 4: uno por hogar). Solo lo leen las cuentas del
 * hogar: para otra cuenta (p. ej., el superadministrador) se devuelve un perfil vacío, porque
 * los gustos y restricciones del hogar no son visibles para la administración de la plataforma.
 */
export async function getProfile(supabase: SupabaseServerClient, userId: string): Promise<Profile> {
  const householdId = await getHouseholdId(supabase, userId);
  if (!householdId) {
    return toProfile(null);
  }
  const [profile, members] = await Promise.all([
    supabase.from("preference_profiles").select(PROFILE_COLUMNS).eq("household_id", householdId).maybeSingle<ProfileRow>(),
    getHouseholdMembers(supabase, householdId),
  ]);
  if (profile.error) {
    throw new Error("No se pudo leer el perfil.");
  }
  return toProfile(profile.data, members);
}
