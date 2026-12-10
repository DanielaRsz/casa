import { formatMXN } from "@/core/money";

export type PriceSource = "estimado" | "ticket" | "manual";

const BADGE: Record<PriceSource, string> = {
  estimado: "bg-amber-100 text-amber-800",
  ticket: "bg-emerald-100 text-emerald-800",
  manual: "bg-sky-100 text-sky-800",
};

type Props = { cents: number; source?: PriceSource; className?: string };

/** Importe en MXN con la insignia opcional de su origen («estimado» se marca siempre; CL6). */
export function MoneyText({ cents, source, className = "" }: Props) {
  return (
    <span className={`inline-flex items-center gap-1.5 tabular-nums ${className}`}>
      {formatMXN(cents)}
      {source ? (
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[source]}`}>{source}</span>
      ) : null}
    </span>
  );
}
