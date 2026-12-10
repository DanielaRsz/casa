import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { HealthRecommendations } from "@/modules/health/components/HealthRecommendations";
import { CONDITION_RULES } from "@/modules/health/conditions";
import { GenerateMenuForm } from "@/modules/menu/components/GenerateMenuForm";
import { SharedMenuNotice } from "@/modules/household/components/SharedMenuNotice";
import { getActiveMenu } from "@/modules/menu/queries";
import { getProfile } from "@/modules/profile/queries";
import { isProfileComplete } from "@/modules/profile/schemas";
import { addDays, mexicoCityToday } from "@/core/dates";
import { formatMXN } from "@/core/money";

export const metadata: Metadata = { title: "Nuevo menú" };

/** Generar (o regenerar) el menú de 15 días (US4). */
export default async function GenerateMenuPage() {
  const { supabase, user } = await requireUser();
  const [profile, active] = await Promise.all([getProfile(supabase, user.id), getActiveMenu(supabase, user.id)]);
  const today = mexicoCityToday();
  const complete = isProfileComplete(profile);

  return (
    <>
      <Header title="Nuevo menú" backHref="/" />
      <main className="flex flex-col gap-6 px-4 py-4">
        <section className="card flex flex-col gap-2 p-4 text-sm">
          <h2 className="text-base font-bold">Tu perfil</h2>
          {complete ? (
            <dl className="grid grid-cols-2 gap-y-1">
              <dt className="text-neutral-500">Presupuesto</dt>
              <dd className="font-medium">{formatMXN(profile.budgetCents)} / 15 días</dd>
              <dt className="text-neutral-500">Personas</dt>
              <dd className="font-medium">
                {profile.members.length > 0 ? profile.members.map((member) => member.name).join(", ") : profile.householdSize}
              </dd>
              <dt className="text-neutral-500">Restricciones</dt>
              <dd>{profile.restrictions.join(", ") || "ninguna"}</dd>
              <dt className="text-neutral-500">Salud</dt>
              <dd>{profile.healthConditions.map((condition) => CONDITION_RULES[condition].label).join(", ") || "sin padecimientos"}</dd>
            </dl>
          ) : (
            <p className="text-amber-800">
              Completa tu presupuesto y número de personas para generar un menú.
            </p>
          )}
          <Link href="/perfil" className="mt-1 min-h-11 content-center font-medium text-brand underline">
            {complete ? "Editar perfil" : "Completar perfil"}
          </Link>
        </section>

        <SharedMenuNotice supabase={supabase} context="generar" />

        <HealthRecommendations conditions={profile.healthConditions} compact />

        <GenerateMenuForm today={today} maxDate={addDays(today, 30)} hasActiveMenu={active !== null} />

        <Link href="/menu/ejemplos" className="card pressable flex flex-col gap-1 p-4">
          <span className="font-semibold">¿Prefieres uno ya armado?</span>
          <span className="text-sm text-neutral-600">
            Elige un menú de ejemplo (económico, vegetariano o alto en proteína). No usa la IA.
          </span>
        </Link>
      </main>
    </>
  );
}
