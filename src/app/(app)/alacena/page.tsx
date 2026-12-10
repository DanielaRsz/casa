import type { Metadata } from "next";
import Link from "next/link";
import { Camera, Leaf, Plus, Refrigerator, ScanLine } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { advisorContextFrom } from "@/modules/foods/advisor";
import { PantryItemForm } from "@/modules/pantry/components/PantryItemForm";
import { PantryList } from "@/modules/pantry/components/PantryList";
import { getPantry } from "@/modules/pantry/queries";
import { getProfile } from "@/modules/profile/queries";

export const metadata: Metadata = { title: "Alacena" };

const addManual = (
  <>
    <Plus aria-hidden className="size-5" />
    Agregar
  </>
);

/**
 * Alacena: lo que hay en casa (US2, CL7), con escáner de refri, buscador y filtros, macros y
 * avisos de salud.
 */
export default async function PantryPage() {
  const { supabase, user } = await requireUser();
  const [items, profile] = await Promise.all([getPantry(supabase, user.id), getProfile(supabase, user.id)]);
  const advisor = advisorContextFrom(profile);
  const expired = items.filter((item) => item.caducado).length;
  const soon = items.filter((item) => !item.caducado && item.porCaducar).length;

  return (
    <>
      <Header title="Alacena" />
      <main className="flex flex-col gap-5 px-4 py-4">
        <section className="card flex animate-fade-up flex-col gap-4 overflow-hidden p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Escáner de refri</h2>
              <p className="text-sm text-neutral-600">Toma una foto y reconocemos tus ingredientes.</p>
            </div>
            <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <ScanLine className="size-6" />
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <span className="rounded-2xl bg-brand-soft px-2 py-3 text-xs text-brand-dark">
              <strong className="block text-xl tabular-nums">{items.length}</strong>en casa
            </span>
            <span className="rounded-2xl bg-amber-50 px-2 py-3 text-xs text-amber-800">
              <strong className="block text-xl tabular-nums">{soon}</strong>por caducar
            </span>
            <span className="rounded-2xl bg-red-50 px-2 py-3 text-xs text-red-700">
              <strong className="block text-xl tabular-nums">{expired}</strong>caducados
            </span>
          </div>
          <Link href="/alacena/capturar" className={buttonClasses("primario", "min-h-14 w-full text-lg")}>
            <Camera aria-hidden className="size-6" />
            Escanear mi refri
          </Link>
          <p className="flex items-center justify-center gap-1.5 text-xs text-neutral-500">
            <Leaf aria-hidden className="size-3.5 text-brand" />
            Usamos primero lo que está por caducar y no te pedimos comprar lo que ya tienes.
          </p>
        </section>

        {items.length === 0 ? (
          <section className="flex flex-col items-center gap-3 py-6 text-center">
            <span className="flex size-16 animate-float items-center justify-center rounded-3xl bg-brand-gradient text-white shadow-lg">
              <Refrigerator aria-hidden className="size-8" />
            </span>
            <h2 className="text-lg font-bold">Tu alacena está vacía</h2>
            <p className="text-sm text-neutral-600">
              Escanea tu refri, toma foto de tu ticket o agrega tus productos: te mostramos sus macros y si le convienen a tu hogar.
            </p>
            <PantryItemForm triggerLabel={addManual} advisor={advisor} />
          </section>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold">Lo que tienes</h2>
              <PantryItemForm triggerLabel={addManual} triggerVariant="secundario" advisor={advisor} />
            </div>
            <PantryList items={items} advisor={advisor} />
          </>
        )}
      </main>
    </>
  );
}
