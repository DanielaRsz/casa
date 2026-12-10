import { TriangleAlert } from "lucide-react";
import type { HealthWarning } from "../guidance";

/** Lista de avisos de salud de un platillo o de un día. */
export function HealthWarnings({ warnings }: { warnings: HealthWarning[] }) {
  if (warnings.length === 0) {
    return null;
  }
  return (
    <ul role="note" aria-label="Avisos de salud" className="flex flex-col gap-1.5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      {warnings.map((warning) => (
        <li key={warning.label} className="flex gap-2">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span><span className="font-medium">{warning.label}:</span> {warning.detail}</span>
        </li>
      ))}
    </ul>
  );
}
