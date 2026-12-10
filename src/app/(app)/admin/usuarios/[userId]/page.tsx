import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { requireSuperadmin } from "@/modules/auth/guards";
import { ReadOnlyAccount } from "@/modules/admin/components/ReadOnlyAccount";
import { ReadOnlyMenu } from "@/modules/admin/components/ReadOnlyMenu";
import { ReadOnlyPantry } from "@/modules/admin/components/ReadOnlyPantry";
import { ReadOnlyPrices } from "@/modules/admin/components/ReadOnlyPrices";
import { ReadOnlyProfile } from "@/modules/admin/components/ReadOnlyProfile";
import { ReadOnlyRecipes } from "@/modules/admin/components/ReadOnlyRecipes";
import { getUserSnapshot } from "@/modules/admin/queries";

export const metadata: Metadata = { title: "Datos del usuario" };

const TABS = [
  { key: "cuenta", label: "Cuenta" },
  { key: "perfil", label: "Perfil" },
  { key: "alacena", label: "Alacena" },
  { key: "precios", label: "Precios" },
  { key: "menu", label: "Menú" },
  { key: "recetas", label: "Recetas" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** Datos de un usuario para el superadministrador, en SOLO LECTURA (FR-026). */
export default async function UserDetailPage({ params, searchParams }: PageProps<"/admin/usuarios/[userId]">) {
  await requireSuperadmin();
  const { userId } = await params;
  const { tab: rawTab } = (await searchParams) as { tab?: string };
  const tab: TabKey = TABS.some((item) => item.key === rawTab) ? (rawTab as TabKey) : "cuenta";
  const snapshot = await getUserSnapshot(userId);
  if (!snapshot) {
    notFound();
  }

  return (
    <>
      <Header title="Datos del usuario" backHref="/admin/usuarios" />
      <div className="flex flex-col gap-1 px-4 pt-4">
        <p className="font-semibold break-all">{snapshot.account.email}</p>
        <div className="flex gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${snapshot.account.active ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200"}`}>
            {snapshot.account.active ? "Activo" : "Inactivo"}
          </span>
          <span className="rounded-full bg-neutral-800 px-2 py-0.5 text-xs font-medium text-white">Solo lectura</span>
        </div>
      </div>
      <nav aria-label="Secciones" className="overflow-x-auto [scrollbar-width:none]">
        <ul className="flex gap-2 px-4 py-3">
          {TABS.map((item) => (
            <li key={item.key}>
              <Link href={`/admin/usuarios/${userId}?tab=${item.key}`} replace scroll={false}
                aria-current={tab === item.key ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap ${
                  tab === item.key ? "bg-brand text-white" : "bg-neutral-100 text-neutral-700"
                }`}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <main className="px-4 pb-4">
        {tab === "cuenta" ? <ReadOnlyAccount account={snapshot.account} /> : null}
        {tab === "perfil" ? <ReadOnlyProfile /> : null}
        {tab === "alacena" ? <ReadOnlyPantry items={snapshot.pantry} /> : null}
        {tab === "precios" ? <ReadOnlyPrices prices={snapshot.prices} /> : null}
        {tab === "menu" ? <ReadOnlyMenu active={snapshot.active} shopping={snapshot.shopping} history={snapshot.history} /> : null}
        {tab === "recetas" ? <ReadOnlyRecipes recipes={snapshot.recipes} /> : null}
      </main>
    </>
  );
}
