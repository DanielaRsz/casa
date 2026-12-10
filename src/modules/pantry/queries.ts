import "server-only";
import { z } from "zod";
import { addDays, mexicoCityToday } from "@/core/dates";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { UNITS } from "@/core/units";
import { dataScope } from "@/modules/household/scope";
import { POR_CADUCAR_DIAS } from "@/modules/menu/lib/validate-menu";
import type { PantryItem } from "./schemas";

const RowSchema = z.object({
  id: z.string(),
  name: z.string(),
  normalized_name: z.string(),
  quantity: z.coerce.number(),
  unit: z.enum(UNITS),
  expires_on: z.string().nullable(),
  source: z.enum(["foto", "ticket", "manual", "compra"]),
});

/**
 * Alacena del hogar de `userId` ordenada por caducidad (sin fecha al final) y nombre, con los indicadores
 * «caducado» y «por caducar» (≤ 3 días) en la zona de la Ciudad de México.
 */
export async function getPantry(supabase: SupabaseServerClient, userId: string): Promise<PantryItem[]> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await supabase
    .from("pantry_items")
    .select("id, name, normalized_name, quantity, unit, expires_on, source")
    .eq(scope.column, scope.value)
    .order("expires_on", { ascending: true, nullsFirst: false })
    .order("name", { ascending: true });
  if (error) {
    throw new Error("No se pudo leer la alacena.");
  }
  const today = mexicoCityToday();
  const soon = addDays(today, POR_CADUCAR_DIAS);
  return z
    .array(RowSchema)
    .parse(data)
    .map((row) => ({
      ...row,
      caducado: row.expires_on !== null && row.expires_on < today,
      porCaducar: row.expires_on !== null && row.expires_on >= today && row.expires_on <= soon,
    }));
}
