"use client";

import { useId } from "react";
import { AlertTriangle, Info, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { KCAL_ADJUST_MAX, KCAL_ADJUST_MIN, KCAL_ADJUST_STEP, type CalorieWarning, type computeTargets } from "../members";
import type { MemberDraft } from "../member-draft";

type Props = {
  draft: MemberDraft;
  targets: ReturnType<typeof computeTargets>;
  onChange: (patch: Partial<MemberDraft>) => void;
};

const PRESETS = [
  { label: "Déficit agresivo", value: -750 },
  { label: "Déficit moderado", value: -500 },
  { label: "Déficit suave", value: -250 },
  { label: "Superávit suave", value: 250 },
  { label: "Superávit moderado", value: 500 },
] as const;

const WARNING_STYLE: Record<CalorieWarning["level"], string> = {
  alto: "bg-red-50 text-red-800",
  medio: "bg-amber-50 text-amber-900",
  info: "bg-sky-50 text-sky-900",
};

const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("es-MX")}`;
const kg = (value: number) => Math.abs(value).toLocaleString("es-MX", { maximumFractionDigits: 2 });

function clamp(value: number): number {
  const stepped = Math.round(value / KCAL_ADJUST_STEP) * KCAL_ADJUST_STEP;
  return Math.min(KCAL_ADJUST_MAX, Math.max(KCAL_ADJUST_MIN, stepped));
}

/** Ajuste opcional de calorías (superávit o déficit regulable) con sus advertencias. */
export function CalorieAdjust({ draft, targets, onChange }: Props) {
  const id = useId();
  const manual = draft.kcalAdjust !== null;
  const minor = draft.age.trim() !== "" && Number(draft.age.replace(",", ".")) < 18;
  const setAdjust = (value: number | null) => onChange({ kcalAdjust: value === null ? null : clamp(value) });

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3 rounded-3xl border border-neutral-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <SlidersHorizontal aria-hidden className="size-4 text-brand" />
        <h3 id={`${id}-title`} className="text-sm font-bold">Ajustar calorías <span className="font-normal text-neutral-500">(opcional)</span></h3>
      </div>

      <div className="flex gap-1 rounded-2xl bg-neutral-100 p-1" role="group" aria-label="Modo de la meta de calorías">
        <button type="button" aria-pressed={!manual} onClick={() => setAdjust(null)}
          className={`pressable min-h-10 flex-1 rounded-xl text-sm font-semibold ${!manual ? "bg-white shadow" : "text-neutral-500"}`}>
          Según objetivo
        </button>
        <button type="button" aria-pressed={manual} disabled={minor}
          onClick={() => setAdjust(targets ? targets.autoKcal - targets.tdee : 0)}
          className={`pressable min-h-10 flex-1 rounded-xl text-sm font-semibold disabled:opacity-40 ${manual ? "bg-white shadow" : "text-neutral-500"}`}>
          Manual
        </button>
      </div>

      {minor ? (
        <p className="text-xs text-neutral-500">En menores de edad no se aplica superávit ni déficit manual.</p>
      ) : !manual ? (
        <p className="text-xs text-neutral-500">
          La meta sale de tu objetivo. Elige «Manual» para fijar tú el superávit o el déficit.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Restar 50 kcal" onClick={() => setAdjust(draft.kcalAdjust! - KCAL_ADJUST_STEP)}
              className="pressable flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-100">
              <Minus aria-hidden className="size-4" />
            </button>
            <input type="range" min={KCAL_ADJUST_MIN} max={KCAL_ADJUST_MAX} step={KCAL_ADJUST_STEP}
              value={draft.kcalAdjust!} onChange={(event) => setAdjust(Number(event.target.value))}
              aria-label="Superávit o déficit en kcal al día" aria-valuetext={`${signed(draft.kcalAdjust!)} kcal al día`}
              className="h-2 flex-1 accent-brand" />
            <button type="button" aria-label="Sumar 50 kcal" onClick={() => setAdjust(draft.kcalAdjust! + KCAL_ADJUST_STEP)}
              className="pressable flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-100">
              <Plus aria-hidden className="size-4" />
            </button>
          </div>

          <p className="text-center text-2xl font-bold tabular-nums">
            {signed(draft.kcalAdjust!)} <span className="text-sm font-semibold text-neutral-500">kcal al día</span>
            <span className="block text-xs font-semibold text-neutral-500">
              {draft.kcalAdjust! < 0 ? "déficit" : draft.kcalAdjust! > 0 ? "superávit" : "igual a tu gasto"}
            </span>
          </p>

          <div className="flex flex-wrap justify-center gap-1.5">
            {PRESETS.map((preset) => (
              <button key={preset.value} type="button" aria-pressed={draft.kcalAdjust === preset.value} onClick={() => setAdjust(preset.value)}
                className={`pressable min-h-8 rounded-full border px-3 text-xs font-semibold ${
                  draft.kcalAdjust === preset.value ? "border-brand bg-brand-soft text-brand-dark" : "border-neutral-200 text-neutral-600"
                }`}>
                {preset.label} ({signed(preset.value)})
              </button>
            ))}
          </div>
        </>
      )}

      {targets ? (
        <dl className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Gasta", `${targets.tdee.toLocaleString("es-MX")}`],
            ["Meta", `${targets.kcal.toLocaleString("es-MX")}`],
            ["Por semana", targets.weeklyKg === 0 ? "estable" : `${targets.weeklyKg < 0 ? "−" : "+"}${kg(targets.weeklyKg)} kg`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-neutral-50 px-1 py-1.5">
              <dt className="text-[10px] text-neutral-500">{label}</dt>
              <dd className="text-sm font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-neutral-500">Con edad, altura y peso verás tu meta y el cambio de peso esperado.</p>
      )}
      {targets && targets.weeklyKg !== 0 ? (
        <p className="text-center text-xs text-neutral-500">
          ≈ {targets.weeklyKg < 0 ? "−" : "+"}{kg(targets.weeklyKg * 4.3)} kg al mes y {targets.weeklyKg < 0 ? "−" : "+"}{kg(targets.weeklyKg * 13)} kg en 3 meses, si se cumple a diario.
        </p>
      ) : null}

      {targets && targets.warnings.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label="Advertencias de la meta de calorías">
          {targets.warnings.map((warning) => (
            <li key={warning.text} className={`flex gap-2 rounded-xl px-3 py-2 text-xs leading-snug ${WARNING_STYLE[warning.level]}`}>
              {warning.level === "info" ? <Info aria-hidden className="mt-px size-3.5 shrink-0" /> : <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />}
              {warning.text}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
