import { HeartPulse } from "lucide-react";
import { CONDITION_RULES, type HealthCondition } from "../conditions";

type Props = { conditions: readonly HealthCondition[]; compact?: boolean };

/** Recomendaciones por padecimiento: qué se evita, qué se procura y consejos. */
export function HealthRecommendations({ conditions, compact = false }: Props) {
  if (conditions.length === 0) {
    return null;
  }
  return (
    <section aria-label="Recomendaciones de salud" className="flex flex-col gap-3 rounded-3xl bg-rose-50 p-4 ring-1 ring-rose-200">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <HeartPulse aria-hidden className="size-5 text-rose-600" />
        Recomendaciones para tu salud
      </h2>
      {conditions.map((condition) => {
        const rule = CONDITION_RULES[condition];
        return (
          <details key={condition} open={!compact} className="group rounded-2xl bg-white p-3 text-sm shadow-sm">
            <summary className="min-h-8 cursor-pointer font-medium">{rule.label}</summary>
            <div className="mt-2 flex flex-col gap-2 text-neutral-700">
              <p>{rule.summary}</p>
              {rule.avoid.length > 0 ? (
                <p><span className="font-medium text-red-700">No saldrá en tu menú:</span> {rule.avoid.join(", ")}.</p>
              ) : null}
              {rule.limit.length > 0 ? (
                <p><span className="font-medium text-amber-800">Con moderación:</span> {rule.limit.join(", ")}.</p>
              ) : null}
              <p><span className="font-medium text-emerald-800">Procura:</span> {rule.prefer.join(", ")}.</p>
              <ul className="list-disc pl-5">
                {rule.tips.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </details>
        );
      })}
      <p className="text-xs text-neutral-500">
        Son recomendaciones generales y no sustituyen la indicación de tu médico o nutriólogo.
      </p>
    </section>
  );
}
