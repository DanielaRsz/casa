import type { Metadata } from "next";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { HouseholdSharing } from "@/modules/household/components/HouseholdSharing";
import { getSharingOverview } from "@/modules/household/sharing-queries";

export const metadata: Metadata = { title: "Hogar" };

/** Hogar: invitaciones, hogar activo, cuentas del hogar y propiedad (LIFE OS, Fase 5). */
export default async function HouseholdPage() {
  const { supabase } = await requireUser();
  const overview = await getSharingOverview(supabase);

  return (
    <>
      <Header title="Hogar" backHref="/perfil" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <HouseholdSharing households={overview.households} active={overview.active} received={overview.received} coGuardianInvitations={overview.coGuardianInvitations} />
      </main>
    </>
  );
}
