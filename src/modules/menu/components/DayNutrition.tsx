import type { NutritionTargets } from "@/modules/health/conditions";
import { HealthWarnings } from "@/modules/health/components/HealthWarnings";
import { dayHealthWarnings } from "@/modules/health/guidance";
import {
  AVATAR_GRADIENTS,
  averageTargets,
  computeTargets,
  formatPortion,
  initials,
  portionFactor,
  type HouseholdMember,
} from "@/modules/household/members";
import type { Nutrition } from "../schemas";
import { sumNutrition } from "../lib/nutrition";
import { NutritionFacts } from "./NutritionFacts";

/** Total del día por persona: suma de desayuno, comida y cena, y porción sugerida a cada quien. */
type Props = { dishes: { nutrition: Nutrition | null }[]; healthTargets?: NutritionTargets; members?: HouseholdMember[] };

export function DayNutrition({ dishes, healthTargets = {}, members = [] }: Props) {
  const { total, missing } = sumNutrition(dishes.map((dish) => dish.nutrition));
  if (missing === dishes.length) {
    return null;
  }
  const note =
    missing > 0
      ? `Faltan datos de ${missing} ${missing === 1 ? "platillo" : "platillos"}; el total es parcial.`
      : "Suma aproximada de desayuno, comida y cena (porción estándar).";
  // Con datos parciales, los mínimos del día no se pueden juzgar.
  const warnings = missing === 0 ? dayHealthWarnings(total, healthTargets) : [];
  const average = averageTargets(members);
  const portions = members.flatMap((member, index) => {
    const target = computeTargets(member);
    return target ? [{ member, index, target, factor: portionFactor(target.kcal, total.kcal) }] : [];
  });

  return (
    <div className="flex flex-col gap-2">
      <NutritionFacts nutrition={total} title="Total del día por persona" note={note} target={average} />
      {missing === 0 && portions.length > 0 ? (
        <section aria-label="Porciones sugeridas" className="card flex flex-col gap-2 p-4">
          <h2 className="text-sm font-bold">Porciones sugeridas hoy</h2>
          <ul className="flex flex-col gap-2">
            {portions.map(({ member, index, target, factor }) => (
              <li key={member.id} className="flex items-center gap-3">
                <span aria-hidden className={`flex size-9 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length]}`}>
                  {initials(member.name)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{member.name}</span>
                  <span className="text-xs text-neutral-500 tabular-nums">Meta {target.kcal.toLocaleString("es-MX")} kcal · {target.protein_g} g proteína</span>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${factor > 1 ? "bg-indigo-100 text-indigo-800" : factor < 1 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}>
                  {formatPortion(factor)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-neutral-500">Según la meta de calorías de cada quien frente al total del día.</p>
        </section>
      ) : null}
      <HealthWarnings warnings={warnings} />
    </div>
  );
}
