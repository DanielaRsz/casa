import { NUTRIENTS, type Nutrition } from "../schemas";
import { formatNutrient, NUTRIENT_LABEL } from "../lib/nutrition";

type Props = { nutrition: Nutrition; title: string; note?: string; target?: Nutrition | null };

const COLOR: Record<keyof Nutrition, string> = {
  kcal: "bg-brand",
  protein_g: "bg-protein",
  carbs_g: "bg-carbs",
  fat_g: "bg-fat",
  fiber_g: "bg-fiber",
};

/** Calorías, macros y fibra (por persona), con barra de reparto y metas opcionales. */
export function NutritionFacts({ nutrition, title, note, target }: Props) {
  return (
    <section aria-label={title} className="card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="text-gradient text-lg font-extrabold tabular-nums">{formatNutrient("kcal", nutrition.kcal)}</span>
      </div>
      <MacroBar nutrition={nutrition} />
      <dl className="grid grid-cols-4 gap-2">
        {NUTRIENTS.filter((key) => key !== "kcal").map((key) => {
          const goal = target?.[key];
          const pct = goal ? Math.min(100, Math.round((nutrition[key] / goal) * 100)) : null;
          return (
            <div key={key} className="flex flex-col gap-1 rounded-2xl bg-neutral-50 px-2 py-2">
              <dt className="flex items-center gap-1 text-[11px] text-neutral-500" title={NUTRIENT_LABEL[key].long}>
                <span aria-hidden className={`size-2 rounded-full ${COLOR[key]}`} />
                {NUTRIENT_LABEL[key].grid}
              </dt>
              <dd className="text-sm font-bold tabular-nums">{formatNutrient(key, nutrition[key])}</dd>
              {pct !== null ? (
                <div aria-label={`${pct} % de la meta`} className="h-1 overflow-hidden rounded-full bg-neutral-200">
                  <div className={`h-full rounded-full ${COLOR[key]}`} style={{ width: `${pct}%` }} />
                </div>
              ) : null}
            </div>
          );
        })}
      </dl>
      {note ? <p className="text-xs text-neutral-500">{note}</p> : null}
    </section>
  );
}

/** Reparto de calorías entre proteína, carbohidratos y grasa. */
export function MacroBar({ nutrition, className = "h-2.5" }: { nutrition: Nutrition; className?: string }) {
  const protein = nutrition.protein_g * 4;
  const carbs = nutrition.carbs_g * 4;
  const fat = nutrition.fat_g * 9;
  const total = protein + carbs + fat;
  if (total <= 0) {
    return null;
  }
  const parts = [
    { key: "Proteína", value: protein, color: "bg-protein" },
    { key: "Carbohidratos", value: carbs, color: "bg-carbs" },
    { key: "Grasa", value: fat, color: "bg-fat" },
  ];
  const label = parts.map((part) => `${part.key} ${Math.round((part.value / total) * 100)} %`).join(", ");
  return (
    <div role="img" aria-label={`Reparto de calorías: ${label}`} className={`flex w-full gap-0.5 overflow-hidden rounded-full ${className}`}>
      {parts.map((part) => (
        <div key={part.key} className={`${part.color} h-full first:rounded-l-full last:rounded-r-full`} style={{ width: `${(part.value / total) * 100}%` }} />
      ))}
    </div>
  );
}

/** Anillo de progreso (p. ej. calorías del día contra la meta). */
export function MacroRing({
  value,
  target,
  size = 96,
  label,
  sublabel,
  tone = "light",
}: {
  value: number;
  target: number;
  size?: number;
  label: string;
  sublabel?: string;
  tone?: "light" | "dark";
}) {
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = target > 0 ? Math.min(value / target, 1) : 0;
  const id = `ring-${size}-${Math.round(value)}-${Math.round(target)}`;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fb923c" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke}
          className={tone === "dark" ? "stroke-white/15" : "stroke-neutral-200"} />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
          stroke={`url(#${id})`} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - pct)}
          style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
        <span className="text-lg font-extrabold tabular-nums">{label}</span>
        {sublabel ? <span className={`text-[10px] ${tone === "dark" ? "text-white/70" : "text-neutral-500"}`}>{sublabel}</span> : null}
      </div>
    </div>
  );
}

/** Versión en una línea para las tarjetas de platillo. */
export function NutritionInline({ nutrition }: { nutrition: Nutrition }) {
  const label = NUTRIENTS.map((key) => `${NUTRIENT_LABEL[key].long}: ${formatNutrient(key, nutrition[key])}`).join(", ");
  return (
    <div aria-label={`Por persona: ${label}`} className="flex flex-col gap-1.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600 tabular-nums">
        <span className="rounded-full bg-brand-soft px-2 py-0.5 font-bold text-brand-dark">{formatNutrient("kcal", nutrition.kcal)}</span>
        <span><span className="font-semibold text-protein">P</span> {formatNutrient("protein_g", nutrition.protein_g)}</span>
        <span><span className="font-semibold text-carbs">C</span> {formatNutrient("carbs_g", nutrition.carbs_g)}</span>
        <span><span className="font-semibold text-fat">G</span> {formatNutrient("fat_g", nutrition.fat_g)}</span>
        <span><span className="font-semibold text-fiber">F</span> {formatNutrient("fiber_g", nutrition.fiber_g)}</span>
      </p>
      <MacroBar nutrition={nutrition} className="h-1.5" />
    </div>
  );
}
