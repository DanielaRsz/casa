import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { formatMXN } from "@/core/money";

/** Alerta de exceso de presupuesto tras corregir precios (FR-031, excepción de RN2, R10). */
export function OverBudgetBanner({ overBudgetCents }: { overBudgetCents: number }) {
  return (
    <section role="alert" className="flex flex-col gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert aria-hidden className="size-5" />
        Tu lista supera el presupuesto por {formatMXN(overBudgetCents)}
      </p>
      <p className="text-sm">Reemplaza algunos platillos por opciones más económicas para volver a tu presupuesto.</p>
      <Link href="/" className="min-h-11 content-center text-sm font-medium underline">
        Reemplazar platillos
      </Link>
    </section>
  );
}
