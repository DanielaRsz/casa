import { revalidatePath } from "next/cache";
import { requireUserForApi } from "@/modules/auth/guards";
import { generateMenu } from "@/modules/menu/lib/generate-menu";
import { loadPantryStock, loadPrices } from "@/modules/menu/lib/menu-context";
import { GenerateMenuInputSchema } from "@/modules/menu/schemas";
import { getProfile } from "@/modules/profile/queries";
import { isProfileComplete } from "@/modules/profile/schemas";
import { readJson, respond } from "@/core/api-response";
import { consumeQuota, hasQuota } from "@/core/ai/quota";
import { mexicoCityToday } from "@/core/dates";
import { fail, fromZodError, ok } from "@/core/result";

// Plazo interno de 80 s en generateMenu (SC-007); este es el tope de la plataforma.
export const maxDuration = 120;

/** Genera el menú de 15 días y su lista de compras (FR-014 a FR-019, FR-033). */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }
  const { supabase, user } = auth.data;

  const parsed = GenerateMenuInputSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return respond(fromZodError(parsed.error));
  }

  const profile = await getProfile(supabase, user.id);
  if (!isProfileComplete(profile)) {
    return respond(fail("PERFIL_INCOMPLETO"));
  }
  // Solo se consulta: la cuota de menús se descuenta únicamente si se crea el menú.
  const quota = await hasQuota(supabase, "menu");
  if (!quota.ok) {
    return respond(quota);
  }

  const [pantry, prices] = await Promise.all([loadPantryStock(supabase, user.id), loadPrices(supabase, user.id)]);
  const generated = await generateMenu({
    context: { profile, pantry, prices },
    startDate: parsed.data.startDate,
    today: mexicoCityToday(),
  });
  if (!generated.ok) {
    return respond(generated);
  }

  const consumed = await consumeQuota(supabase, "menu");
  if (!consumed.ok) {
    return respond(consumed);
  }

  const { data: menuId, error } = await supabase.rpc("create_menu", { p_menu: generated.data.payload });
  if (error || typeof menuId !== "string") {
    return respond(fail("ERROR_INESPERADO"));
  }

  // Estimaciones nuevas: nunca sobrescriben precios de ticket ni manuales.
  if (generated.data.newEstimates.length > 0) {
    await supabase.from("ingredient_prices").upsert(
      generated.data.newEstimates.map((estimate) => ({ ...estimate, source: "estimado" })),
      { onConflict: "household_id,normalized_name,base_unit", ignoreDuplicates: true },
    );
  }

  revalidatePath("/");
  revalidatePath("/compras");
  return respond(ok({ menuId, unusedPantry: generated.data.unusedPantry }));
}
