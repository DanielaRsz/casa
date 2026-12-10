import Link from "next/link";
import { ChevronRight, House, Mail } from "lucide-react";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { countReceivedInvitations } from "../sharing-queries";

/**
 * Acceso a la pantalla Hogar. Con `onlyInvitations` solo aparece si hay invitaciones pendientes
 * (aviso de la portada); si no, es el enlace fijo del perfil.
 */
export async function HouseholdLink({ supabase, onlyInvitations = false }: { supabase: SupabaseServerClient; onlyInvitations?: boolean }) {
  const pending = await countReceivedInvitations(supabase);
  if (onlyInvitations && pending === 0) {
    return null;
  }
  const Icon = pending > 0 ? Mail : House;
  return (
    <Link
      href="/hogar"
      className="card pressable flex min-h-11 items-center gap-3 p-4 focus-visible:outline-2 focus-visible:outline-brand"
    >
      <Icon aria-hidden className="size-6 shrink-0 text-brand" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">
          {pending > 0 ? pending === 1 ? "Tienes una invitación pendiente" : `Tienes ${pending} invitaciones pendientes` : "Hogar y cuentas"}
        </span>
        <span className="block text-sm text-neutral-600">
          {pending > 0 ? "A un hogar o para compartir una tutela. Revísalas en Hogar." : "Invita a otras cuentas, cambia de hogar o transfiere la propiedad."}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 text-neutral-400" />
    </Link>
  );
}
