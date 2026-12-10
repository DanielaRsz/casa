"use client";

import { CONDITION_RULES, HEALTH_CONDITIONS, type HealthCondition } from "../conditions";

type Props = { values: HealthCondition[]; onChange: (values: HealthCondition[]) => void; error?: string | undefined };

/** Casillas de padecimientos de salud; cada uno ajusta el menú (alimentos prohibidos y metas). */
export function HealthConditionsPicker({ values, onChange, error }: Props) {
  const toggle = (condition: HealthCondition) =>
    onChange(values.includes(condition) ? values.filter((value) => value !== condition) : [...values, condition]);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium text-neutral-800">Padecimientos de salud</legend>
      <p className="text-sm text-neutral-500">
        Marca los que haya en casa: el menú evitará lo que les hace daño y te daremos recomendaciones.
      </p>
      <ul className="flex flex-col gap-2">
        {HEALTH_CONDITIONS.map((condition) => {
          const rule = CONDITION_RULES[condition];
          const checked = values.includes(condition);
          return (
            <li key={condition}>
              <label
                className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                  checked ? "border-brand bg-brand-soft" : "border-neutral-300"
                }`}
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(condition)} className="mt-1 size-5 accent-brand" />
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{rule.label}</span>
                  <span className="text-xs text-neutral-600">{rule.summary}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </fieldset>
  );
}
