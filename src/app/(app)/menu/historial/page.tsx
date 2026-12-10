import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, History } from "lucide-react";
import { EmptyState } from "@/core/ui/EmptyState";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { listMenuHistory } from "@/modules/menu/queries";
import { formatLongDate } from "@/core/dates";
import { formatMXN } from "@/core/money";

export const metadata: Metadata = { title: "Historial" };

/** Quincenas anteriores en solo lectura (FR-023). */
export default async function MenuHistoryPage() {
  const { supabase, user } = await requireUser();
  const history = await listMenuHistory(supabase, user.id);

  return (
    <>
      <Header title="Menús anteriores" backHref="/" />
      {history.length === 0 ? (
        <EmptyState icon={History} title="Aún no tienes menús anteriores"
          description="Cuando generes un menú nuevo, el actual se guardará aquí." />
      ) : (
        <ul className="flex flex-col gap-3 px-4 py-4">
          {history.map((menu) => (
            <li key={menu.id}>
              <Link href={`/menu/historial/${menu.id}`}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-neutral-200 p-4 active:bg-neutral-50">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">Del {formatLongDate(menu.start_date)}</span>
                  <span className="text-sm text-neutral-500">
                    Compras {formatMXN(menu.totalCents)} de {formatMXN(menu.budget_cents)} · {menu.household_size}{" "}
                    {menu.household_size === 1 ? "persona" : "personas"}
                  </span>
                </div>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-neutral-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
