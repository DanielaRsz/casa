"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth/guards";
import { getProfile } from "@/modules/profile/queries";
import { isProfileComplete } from "@/modules/profile/schemas";
import { mexicoCityToday } from "@/core/dates";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { toCreateMenuPayload } from "./lib/generate-menu";
import { loadPantryStock, loadPrices } from "./lib/menu-context";
import { previewSampleMenu } from "./samples/build";
import { findSampleMenu } from "./samples/data";
import { DishIdSchema, GenerateMenuInputSchema } from "./schemas";

/** «Ya lo cociné»: descuenta los ingredientes de la alacena sin bajar de cero (FR-022). */
export async function markCooked(input: unknown): Promise<ActionResult<null>> {
  const { supabase } = await requireUser();
  const parsed = DishIdSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  // La RPC es security invoker y filtra por auth.uid(): un platillo ajeno no se encuentra.
  const { error } = await supabase.rpc("mark_dish_cooked", { p_dish_id: parsed.data.dishId });
  if (error) {
    return error.message.includes("PLATILLO_NO_ENCONTRADO") ? fail("NO_ENCONTRADO") : fail("ERROR_INESPERADO");
  }
  revalidatePath("/");
  revalidatePath("/alacena");
  revalidatePath(`/menu/${parsed.data.dishId}`);
  return ok(null);
}

/**
 * Usa un menú de muestra como menú activo, sin IA ni cuota: se ajusta al número de personas, marca
 * lo que hay en la alacena y arma la lista de compras con los precios recordados. Nunca se adopta
 * si choca con las restricciones (RN3); si rebasa el presupuesto, la barra de compras lo avisa.
 */
export async function adoptSampleMenu(input: { sampleId: string; startDate: string }): Promise<ActionResult<null>> {
  const { supabase, user } = await requireUser();
  const sample = findSampleMenu(input.sampleId);
  if (!sample) {
    return fail("NO_ENCONTRADO");
  }
  const parsed = GenerateMenuInputSchema.safeParse({ startDate: input.startDate });
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const profile = await getProfile(supabase, user.id);
  if (!isProfileComplete(profile)) {
    return fail("PERFIL_INCOMPLETO", { message: "Completa tu presupuesto y número de personas para usar un menú." });
  }

  const [pantry, prices] = await Promise.all([loadPantryStock(supabase, user.id), loadPrices(supabase, user.id)]);
  const context = { profile, pantry, prices };
  const preview = previewSampleMenu(sample, context, parsed.data.startDate, mexicoCityToday());
  if (preview.conflicts.length > 0) {
    return fail("IA_RESTRICCION", {
      message: `Este menú incluye ${preview.conflicts.join(", ")}, que está en tus restricciones o no te conviene por salud. Elige otro.`,
    });
  }

  const payload = toCreateMenuPayload(preview.evaluated, context, parsed.data.startDate);
  const { error } = await supabase.rpc("create_menu", { p_menu: payload });
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  revalidatePath("/");
  revalidatePath("/compras");
  revalidatePath("/menu/historial");
  return ok(null);
}
