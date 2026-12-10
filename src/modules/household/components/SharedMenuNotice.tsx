import { TriangleAlert } from "lucide-react";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { activeHouseholdAccountCount } from "../sharing-queries";

/**
 * LIFE OS (decisión del 2026-12-10): en un hogar compartido el menú es de todo el hogar, pero al
 * generarlo solo se consideran los integrantes de la cuenta que lo genera (su persona y a quienes
 * tutela); las restricciones de las demás cuentas son datos personales que no ve (D2, D3). En lugar
 * de filtrarlas, se avisa. Solo aparece si el hogar activo tiene más de una cuenta.
 */
export async function SharedMenuNotice({ supabase, context }: { supabase: SupabaseServerClient; context: "generar" | "menu" }) {
  if ((await activeHouseholdAccountCount(supabase)) <= 1) {
    return null;
  }
  return (
    <p role="note" className="flex gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>
        {context === "generar"
          ? "Compartes este hogar con otras cuentas. El menú solo tomará en cuenta tus integrantes (tú y quienes tutelas): las alergias y restricciones de las demás cuentas no se revisan."
          : "Hogar compartido: el menú solo considera los integrantes de la cuenta que lo generó. Si tú o quienes tutelas tienen alergias o restricciones, revisa los ingredientes."}
      </span>
    </p>
  );
}
