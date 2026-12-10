import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { getProfile } from "@/modules/profile/queries";
import { isProfileComplete } from "@/modules/profile/schemas";
import { loadPantryStock, loadPrices } from "../lib/menu-context";
import { previewSampleMenu, type SamplePreview } from "./build";
import type { SampleMenu } from "./types";

export type SamplePreviewSummary = Pick<SamplePreview, "totalCents" | "conflicts" | "overBudgetCents"> & {
  householdSize: number;
};

/**
 * Costo, restricciones y presupuesto de cada menú de muestra para este usuario. Devuelve null si el
 * perfil no tiene presupuesto ni número de personas.
 */
export async function loadSamplePreviews(
  supabase: SupabaseServerClient,
  userId: string,
  samples: readonly SampleMenu[],
  startDate: string,
  today: string,
): Promise<Map<string, SamplePreviewSummary> | null> {
  const profile = await getProfile(supabase, userId);
  if (!isProfileComplete(profile)) {
    return null;
  }
  const [pantry, prices] = await Promise.all([loadPantryStock(supabase, userId), loadPrices(supabase, userId)]);
  return new Map(
    samples.map((sample) => {
      const { totalCents, conflicts, overBudgetCents } = previewSampleMenu(sample, { profile, pantry, prices }, startDate, today);
      return [sample.id, { totalCents, conflicts, overBudgetCents, householdSize: profile.householdSize }];
    }),
  );
}
