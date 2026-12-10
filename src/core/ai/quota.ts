import "server-only";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { mexicoCityToday } from "@/core/dates";
import { fail, ok, type ActionResult } from "@/core/result";

export type AiKind = "deteccion" | "menu" | "receta" | "ajuste";

/** Límites diarios por usuario (FR-033). Deben coincidir con `consume_ai_quota` en SQL. */
export const AI_DAILY_LIMITS: Record<AiKind, number> = {
  deteccion: 30,
  menu: 5,
  receta: 60,
  ajuste: 40,
};

const KIND_LABEL: Record<AiKind, string> = {
  deteccion: "detección de fotos",
  menu: "menús generados",
  receta: "recetas",
  ajuste: "ajustes del menú",
};

const limitReached = (kind: AiKind) =>
  fail<number>("LIMITE_DIARIO", {
    message: `Llegaste al límite diario de ${KIND_LABEL[kind]}. Vuelve mañana.`,
  });

/** Descuenta una llamada de la cuota del día. Devuelve el uso restante o `LIMITE_DIARIO`. */
export async function consumeQuota(
  supabase: SupabaseServerClient,
  kind: AiKind,
): Promise<ActionResult<number>> {
  const { data, error } = await supabase.rpc("consume_ai_quota", { p_kind: kind });
  if (error || typeof data !== "number") {
    return fail("ERROR_INESPERADO");
  }
  return data < 0 ? limitReached(kind) : ok(data);
}

/**
 * Consulta la cuota del día SIN descontarla (lo usa la generación del menú, que solo descuenta
 * si crea el menú; FR-033). Devuelve el uso restante o `LIMITE_DIARIO`.
 */
export async function hasQuota(
  supabase: SupabaseServerClient,
  kind: AiKind,
): Promise<ActionResult<number>> {
  const { data, error } = await supabase
    .from("ai_usage")
    .select("count")
    .eq("day", mexicoCityToday())
    .eq("kind", kind)
    .maybeSingle();
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  const used = typeof data?.count === "number" ? data.count : 0;
  const remaining = AI_DAILY_LIMITS[kind] - used;
  return remaining > 0 ? ok(remaining) : limitReached(kind);
}
