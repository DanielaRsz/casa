"use client";

import { Trash2 } from "lucide-react";
import { formatLongDate } from "@/core/dates";
import { deleteMeasurement } from "../actions";
import type { Measurement } from "../progress";
import { fmtKg, type RunBody } from "./ui";

/** Historial de registros (más reciente primero); también es la vista en tabla de la gráfica. */
export function MeasurementHistory({ measurements, pending, run }: { measurements: Measurement[]; pending: boolean; run: RunBody }) {
  return (
    <section className="card flex flex-col gap-2 p-4" aria-labelledby="historial-peso">
      <h2 id="historial-peso" className="text-base font-semibold">Historial</h2>
      <table className="w-full text-sm">
        <thead className="sr-only">
          <tr><th>Fecha</th><th>Peso</th><th>Acciones</th></tr>
        </thead>
        <tbody className="divide-y divide-neutral-100">
          {[...measurements].reverse().map((measurement) => (
            <tr key={measurement.id}>
              <td className="py-2">
                <span className="block font-medium">{formatLongDate(measurement.measuredOn)}</span>
                {measurement.note ? <span className="block text-xs text-neutral-500">{measurement.note}</span> : null}
              </td>
              <td className="py-2 text-right font-semibold tabular-nums">{fmtKg(measurement.weightKg)} kg</td>
              <td className="w-12 py-2 text-right">
                <button type="button" disabled={pending} aria-label={`Borrar el registro del ${formatLongDate(measurement.measuredOn)}`}
                  onClick={() => run(() => deleteMeasurement({ id: measurement.id }), "Registro borrado.")}
                  className="pressable inline-flex size-11 items-center justify-center rounded-full text-neutral-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
