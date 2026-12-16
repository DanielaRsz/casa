import type { Metadata } from "next";
import { Header } from "@/core/ui/Header";
import { PasswordChangeForm } from "@/modules/auth/components/PasswordChangeForm";
import { requireUser } from "@/modules/auth/guards";
import { HealthRecommendations } from "@/modules/health/components/HealthRecommendations";
import { HouseholdLink } from "@/modules/household/components/HouseholdLink";
import { ProfileForm } from "@/modules/profile/components/ProfileForm";
import { getProfile } from "@/modules/profile/queries";
import { WardrobeLink } from "@/modules/wardrobe/components/WardrobeLink";

export const metadata: Metadata = { title: "Perfil" };

/** Perfil: preferencias, presupuesto y personas (US3), y cambio de contraseña (FR-004). */
export default async function ProfilePage() {
  const { supabase, user, account } = await requireUser();
  const profile = await getProfile(supabase, user.id);

  return (
    <>
      <Header title="Perfil" />
      <main className="flex flex-col gap-6 px-4 py-4">
        <section className="flex flex-col gap-4">
          <div className="flex animate-fade-up flex-col gap-1 rounded-3xl bg-hero p-5 text-white shadow-xl">
            <p className="text-xs font-semibold tracking-wide text-white/70 uppercase">Tu hogar</p>
            <h2 className="text-2xl leading-tight font-extrabold">Menús hechos a la medida de cada quien</h2>
            <p className="text-sm text-white/80">
              Agrega a cada integrante con su objetivo, medidas y padecimientos: calculamos sus macros y adaptamos el menú.
            </p>
          </div>
          <ProfileForm profile={profile} />
        </section>

        <HouseholdLink supabase={supabase} />

        <WardrobeLink />

        <HealthRecommendations conditions={profile.healthConditions} />

        <section className="card flex flex-col gap-4 p-4">
          <div>
            <h2 className="text-base font-semibold">Cambiar contraseña</h2>
            <p className="text-sm break-all text-neutral-600">{account.email}</p>
          </div>
          <PasswordChangeForm origen="perfil" />
        </section>
      </main>
    </>
  );
}
