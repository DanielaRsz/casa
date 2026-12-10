import type { Metadata } from "next";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { CaptureFlow } from "@/modules/capture/components/CaptureFlow";
import { getPantry } from "@/modules/pantry/queries";

export const metadata: Metadata = { title: "Escanear" };

/** Escaneo del refri, la alacena o un ticket con foto (US2). Compara con lo que ya hay en casa. */
export default async function CapturePage() {
  const { supabase, user } = await requireUser();
  const pantry = await getPantry(supabase, user.id);
  const stock = pantry.map(({ name, normalized_name, quantity, unit }) => ({ name, normalized_name, quantity, unit }));
  return (
    <>
      <Header title="Escanear" backHref="/alacena" />
      <main className="flex flex-col gap-4 px-4 py-4">
        <CaptureFlow pantry={stock} />
      </main>
    </>
  );
}
