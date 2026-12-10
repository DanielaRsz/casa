"use client";

import { CONDITION_RULES, HEALTH_CONDITIONS, type HealthCondition } from "@/modules/health/conditions";
import { ACTIVITIES, ACTIVITY_INFO, BUILD_INFO, BUILDS, GOAL_INFO, GOALS, SEX_LABEL, SEXES } from "../members";
import type { MemberDraft } from "../member-draft";

type Props = { draft: MemberDraft; onChange: (patch: Partial<MemberDraft>) => void };

const SEGMENT = "pressable flex min-h-11 flex-1 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-center text-sm font-semibold";
const INPUT =
  "w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-base tabular-nums shadow-sm focus:outline-2 focus:outline-offset-1 focus:outline-brand";

/** Nombre, sexo, edad, altura, peso, complexión y actividad física. */
export function MemberBodyFields({ draft, onChange }: Props) {
  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-neutral-800">
        Nombre
        <input value={draft.name} maxLength={40} onChange={(event) => onChange({ name: event.target.value })} className={INPUT} placeholder="Ej. Ana" />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-neutral-800">Sexo</span>
        <div className="flex gap-1 rounded-2xl bg-neutral-100 p-1">
          {SEXES.map((sex) => (
            <button key={sex} type="button" aria-pressed={draft.sex === sex} onClick={() => onChange({ sex })}
              className={`${SEGMENT} ${draft.sex === sex ? "bg-white text-neutral-900 shadow" : "text-neutral-500"}`}>
              {SEX_LABEL[sex]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {([
          ["age", "Edad", "años", "34"],
          ["heightCm", "Altura", "cm", "165"],
          ["weightKg", "Peso", "kg", "68"],
        ] as const).map(([key, label, unit, placeholder]) => (
          <label key={key} className="flex flex-col gap-1.5 text-sm font-semibold text-neutral-800">
            {label}
            <span className="relative">
              <input inputMode="decimal" value={draft[key]} placeholder={placeholder}
                onChange={(event) => onChange({ [key]: event.target.value })} className={`${INPUT} pr-10`} />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-neutral-400">{unit}</span>
            </span>
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-neutral-800">Complexión</span>
        <div className="grid grid-cols-3 gap-2">
          {BUILDS.map((build) => (
            <button key={build} type="button" aria-pressed={draft.build === build} onClick={() => onChange({ build })}
              className={`pressable flex flex-col items-start gap-0.5 rounded-2xl border p-2.5 text-left ${
                draft.build === build ? "border-brand bg-brand-soft" : "border-neutral-200 bg-white"
              }`}>
              <span className="text-sm font-bold">{BUILD_INFO[build].label}</span>
              <span className="text-[11px] leading-tight text-neutral-500">{BUILD_INFO[build].hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-neutral-800">Actividad física</span>
        <div className="flex flex-col gap-1.5">
          {ACTIVITIES.map((activity, level) => (
            <button key={activity} type="button" aria-pressed={draft.activity === activity} onClick={() => onChange({ activity })}
              className={`pressable flex min-h-11 items-center gap-3 rounded-2xl border px-3 py-2 text-left ${
                draft.activity === activity ? "border-brand bg-brand-soft" : "border-neutral-200 bg-white"
              }`}>
              <span aria-hidden className="flex items-end gap-0.5">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span key={bar} className={`w-1.5 rounded-full ${bar <= level ? "bg-brand" : "bg-neutral-200"}`} style={{ height: 6 + bar * 3 }} />
                ))}
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-bold">{ACTIVITY_INFO[activity].label}</span>
                <span className="text-xs text-neutral-500">{ACTIVITY_INFO[activity].hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/** Objetivo y padecimientos. */
export function MemberGoalFields({ draft, onChange }: Props) {
  const toggleCondition = (condition: HealthCondition) =>
    onChange({
      conditions: draft.conditions.includes(condition)
        ? draft.conditions.filter((value) => value !== condition)
        : [...draft.conditions, condition],
    });
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-neutral-800">Objetivo</span>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((goal) => (
            <button key={goal} type="button" aria-pressed={draft.goal === goal} onClick={() => onChange({ goal })}
              className={`pressable flex flex-col items-center gap-1 rounded-2xl border p-2.5 text-center ${
                draft.goal === goal ? "border-transparent bg-brand-gradient text-white shadow-lg shadow-green-700/30" : "border-neutral-200 bg-white"
              }`}>
              <span aria-hidden className="text-xl">{GOAL_INFO[goal].emoji}</span>
              <span className="text-xs font-bold">{GOAL_INFO[goal].label}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-neutral-500">{GOAL_INFO[draft.goal].hint}</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-neutral-800">Padecimientos</span>
        <div className="flex flex-wrap gap-1.5">
          {HEALTH_CONDITIONS.map((condition) => {
            const checked = draft.conditions.includes(condition);
            return (
              <button key={condition} type="button" aria-pressed={checked} onClick={() => toggleCondition(condition)}
                title={CONDITION_RULES[condition].summary}
                className={`pressable min-h-9 rounded-full border px-3 text-xs font-semibold ${
                  checked ? "border-rose-300 bg-rose-100 text-rose-900" : "border-neutral-200 bg-white text-neutral-600"
                }`}>
                {checked ? "✓ " : ""}{CONDITION_RULES[condition].label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
