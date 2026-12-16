import { Target, TrendingDown, TrendingUp } from "lucide-react";
import type { Progress } from "../progress";

const kg = (value: number | null) =>
  value === null ? "—" : `${value.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;
const signedKg = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value).toLocaleString("es-MX", { maximumFractionDigits: 1 })} kg`;

/** Tarjeta de progreso: inicial → actual → meta, % de avance y cambio de la media móvil. */
export function ProgressCard({ progress, minor }: { progress: Progress; minor: boolean }) {
  const { initialKg, currentKg, trendKg, goalKg, percent, remainingKg, reached, change7, change30, daysLeft } = progress;
  return (
    <section aria-label="Tu progreso" className="flex flex-col gap-3 rounded-3xl bg-hero p-4 text-white shadow-lg">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {([
          ["Inicial", kg(initialKg)],
          ["Actual", kg(currentKg)],
          [minor ? "Media 7 días" : "Meta", minor ? kg(trendKg) : kg(goalKg)],
        ] as const).map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-white/10 px-1 py-2">
            <dt className="text-[11px] text-white/70">{label}</dt>
            <dd className="text-base font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {percent !== null ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 font-semibold"><Target aria-hidden className="size-4" /> {percent} % del camino</span>
            <span className="text-xs text-white/80 tabular-nums">
              {reached ? "¡Meta alcanzada!" : remainingKg !== null ? `faltan ${Math.abs(remainingKg).toLocaleString("es-MX", { maximumFractionDigits: 1 })} kg` : null}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={percent} aria-label="Avance hacia la meta de peso">
            <div className="h-full rounded-full bg-white" style={{ width: `${percent}%` }} />
          </div>
          {daysLeft !== null ? (
            <p className="text-xs text-white/80">
              {daysLeft > 0 ? `Faltan ${daysLeft} días para tu fecha límite.` : "Tu fecha límite ya pasó: puedes cambiarla o quitarla."}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
        <span>Media de 7 días: <strong className="tabular-nums">{kg(trendKg)}</strong></span>
        {([["7 días", change7], ["30 días", change30]] as const).map(([label, change]) =>
          change === null ? null : (
            <span key={label} className="flex items-center gap-1">
              {change < 0 ? <TrendingDown aria-hidden className="size-3.5" /> : change > 0 ? <TrendingUp aria-hidden className="size-3.5" /> : null}
              {label}: <strong className="tabular-nums">{signedKg(change)}</strong>
            </span>
          ),
        )}
      </p>
      <p className="text-[11px] text-white/60">
        El avance se mide con la media de 7 días para no confundir el agua o la sal de un día con un cambio real.
      </p>
    </section>
  );
}
