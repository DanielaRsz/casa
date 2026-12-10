import { formatMXN } from "@/core/money";
import type { SamplePreviewSummary } from "../samples/load-preview";

const BADGE = "rounded-full px-2 py-0.5 text-xs font-medium";

/** Costo estimado para el hogar y avisos de restricciones o presupuesto de un menú de muestra. */
export function SampleStatus({ preview }: { preview: SamplePreviewSummary | undefined }) {
  if (!preview) {
    return <p className="text-xs text-neutral-500">Completa tu perfil para ver el costo para tu hogar.</p>;
  }
  const people = `${preview.householdSize} ${preview.householdSize === 1 ? "persona" : "personas"}`;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm text-neutral-700">
        Compras aprox. <span className="font-semibold">{formatMXN(preview.totalCents)}</span> para {people}, 15 días
      </p>
      <div className="flex flex-wrap gap-1.5">
        {preview.conflicts.length > 0 ? (
          <span className={`${BADGE} bg-red-100 text-red-800`}>Choca con tus restricciones o tu salud: {preview.conflicts.join(", ")}</span>
        ) : null}
        {preview.overBudgetCents !== null ? (
          <span className={`${BADGE} bg-amber-100 text-amber-900`}>Rebasa tu presupuesto por {formatMXN(preview.overBudgetCents)}</span>
        ) : (
          <span className={`${BADGE} bg-emerald-100 text-emerald-800`}>Dentro de tu presupuesto</span>
        )}
      </div>
    </div>
  );
}
