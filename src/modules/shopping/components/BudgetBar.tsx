import { formatMXN } from "@/core/money";
import type { BudgetStatus } from "../lib/budget-status";

type Props = { totalCents: number; budgetCents: number } & BudgetStatus;

const BAR: Record<BudgetStatus["status"], string> = {
  ok: "bg-emerald-500",
  ajustado: "bg-amber-500",
  excedido: "bg-red-600",
};

/** Total de compras contra el presupuesto, con aviso de «ajustado» (FR-032). */
export function BudgetBar({ totalCents, budgetCents, status, percent }: Props) {
  return (
    <section aria-label="Presupuesto" className="flex flex-col gap-2 rounded-2xl border border-neutral-200 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-neutral-600">Total de compras</span>
        <span className="text-lg font-semibold tabular-nums">
          {formatMXN(totalCents)}
          <span className="text-sm font-normal text-neutral-500"> / {formatMXN(budgetCents)}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(percent, 100)}
        className="h-2 overflow-hidden rounded-full bg-neutral-100"
      >
        <div className={`h-full rounded-full ${BAR[status]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
      {status === "ajustado" ? (
        <p className="text-sm text-amber-800">Tu presupuesto es ajustado ({percent} % usado).</p>
      ) : null}
    </section>
  );
}
