"use client";

import { useId, useState } from "react";
import { formatShortDate } from "@/core/dates";
import { chartGeometry, linePath, type Measurement } from "../progress";

const WIDTH = 320;
const HEIGHT = 180;

const kg = (value: number) => value.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Gráfica de peso en SVG propio (sin librerías): registros como puntos, la media móvil de 7 días
 * como línea y la meta como referencia punteada. Al pasar el dedo o el ratón se ve cada registro.
 */
export function WeightChart({ measurements, goalKg }: { measurements: Measurement[]; goalKg: number | null }) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const geometry = chartGeometry(measurements, goalKg, WIDTH, HEIGHT);
  if (!geometry) {
    return null;
  }
  const { points, trend, goalY, yTicks } = geometry;
  const selected = active === null ? null : points[active];
  const selectedTrend = active === null ? null : trend[active];

  /** Registro más cercano en x al puntero. */
  function pick(clientX: number, rect: DOMRect) {
    const x = ((clientX - rect.left) / rect.width) * WIDTH;
    let best = 0;
    points.forEach((point, index) => {
      if (Math.abs(point.x - x) < Math.abs(points[best]!.x - x)) best = index;
    });
    setActive(best);
  }

  return (
    <figure className="flex flex-col gap-2" aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="sr-only">
        Gráfica de peso del {formatShortDate(geometry.from)} al {formatShortDate(geometry.to)}. Los registros están en la tabla de historial.
      </figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600" aria-hidden>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-neutral-400" /> Registro</li>
        {trend.length > 1 ? <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand" /> Media de 7 días</li> : null}
        {goalY !== null ? <li className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-sky-700" /> Meta</li> : null}
      </ul>

      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full touch-pan-y select-none"
          role="img"
          aria-hidden
          onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
          onPointerDown={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setActive(null)}
        >
          {yTicks.map((tick) => (
            <g key={tick.kg}>
              <line x1={36} x2={WIDTH - 12} y1={tick.y} y2={tick.y} className="stroke-neutral-200" strokeWidth={1} />
              <text x={30} y={tick.y + 3} textAnchor="end" className="fill-neutral-500 text-[9px] tabular-nums">
                {tick.kg.toLocaleString("es-MX")}
              </text>
            </g>
          ))}
          <text x={36} y={HEIGHT - 6} className="fill-neutral-500 text-[9px]">{formatShortDate(geometry.from)}</text>
          {geometry.to !== geometry.from ? (
            <text x={WIDTH - 12} y={HEIGHT - 6} textAnchor="end" className="fill-neutral-500 text-[9px]">{formatShortDate(geometry.to)}</text>
          ) : null}

          {goalY !== null ? (
            <line x1={36} x2={WIDTH - 12} y1={goalY} y2={goalY} className="stroke-sky-700" strokeWidth={1.5} strokeDasharray="4 3" />
          ) : null}

          {selected ? (
            <line x1={selected.x} x2={selected.x} y1={12} y2={HEIGHT - 24} className="stroke-neutral-300" strokeWidth={1} />
          ) : null}

          {points.map((point, index) => (
            <circle key={point.measuredOn} cx={point.x} cy={point.y} r={active === index ? 4.5 : 3}
              className={active === index ? "fill-neutral-700 stroke-white" : "fill-neutral-400 stroke-white"} strokeWidth={1.5} />
          ))}
          {trend.length > 1 ? (
            <path d={linePath(trend)} fill="none" className="stroke-brand" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ) : null}
        </svg>

        {selected && selectedTrend ? (
          <div
            className="pointer-events-none absolute top-0 rounded-xl bg-neutral-900/90 px-2.5 py-1.5 text-xs text-white shadow-lg"
            style={{ left: `${(selected.x / WIDTH) * 100}%`, transform: `translateX(${selected.x > WIDTH / 2 ? "-105%" : "5%"})` }}
          >
            <p className="font-semibold">{formatShortDate(selected.measuredOn)}</p>
            <p className="tabular-nums">{kg(selected.weightKg)} kg · media {kg(selectedTrend.weightKg)}</p>
          </div>
        ) : null}
      </div>
    </figure>
  );
}
