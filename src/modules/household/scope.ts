import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";

/**
 * Alcance de los datos domésticos (LIFE OS, Fase 4): son del hogar (`household_id`).
 *
 * - Para la propia cuenta: su hogar activo, el que decide `current_household_id()` en la base (el
 *   elegido en `/hogar` o, si no eligió, el suyo como `owner` o el primero al que se unió; Fase 5).
 * - Para otra cuenta (el superadministrador en solo lectura, FR-026): RLS no le deja ver las
 *   membresías ajenas, así que se usan las filas que esa cuenta creó (`user_id` = autor).
 */
export type DataScope = { column: "household_id" | "user_id"; value: string };

// Unas consultas por cliente (es decir, por petición) y cuenta.
const householdCache = new WeakMap<object, Map<string, Promise<string | null>>>();

async function readHouseholdId(supabase: SupabaseServerClient, userId: string): Promise<string | null> {
  // RLS solo deja ver las membresías propias: si no hay filas, `userId` no es la cuenta con sesión.
  const { data, error } = await supabase.from("household_users").select("household_id").eq("user_id", userId).limit(1);
  if (error) {
    throw new Error("No se pudo leer el hogar.");
  }
  if ((data ?? []).length === 0) {
    return null;
  }
  const active = await supabase.rpc("current_household_id");
  if (active.error) {
    throw new Error("No se pudo leer el hogar.");
  }
  return (active.data as string | null) ?? null;
}

/** Hogar de `userId` si quien consulta puede verlo (solo la propia cuenta), o null. */
export function getHouseholdId(supabase: SupabaseServerClient, userId: string): Promise<string | null> {
  let byUser = householdCache.get(supabase);
  if (!byUser) {
    byUser = new Map();
    householdCache.set(supabase, byUser);
  }
  let pending = byUser.get(userId);
  if (!pending) {
    pending = readHouseholdId(supabase, userId);
    pending.catch(() => byUser.delete(userId));
    byUser.set(userId, pending);
  }
  return pending;
}

export async function dataScope(supabase: SupabaseServerClient, userId: string): Promise<DataScope> {
  const householdId = await getHouseholdId(supabase, userId);
  return householdId ? { column: "household_id", value: householdId } : { column: "user_id", value: userId };
}

/** ¿La fila doméstica es del hogar de la cuenta? (decide si se muestran acciones). */
export async function isOwnHousehold(supabase: SupabaseServerClient, userId: string, householdId: string): Promise<boolean> {
  return (await getHouseholdId(supabase, userId)) === householdId;
}
