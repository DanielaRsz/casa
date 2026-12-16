"use client";

import { useState } from "react";
import { Target } from "lucide-react";
import { formatLongDate } from "@/core/dates";
import { Button } from "@/core/ui/Button";
import { setBodyGoal } from "../actions";
import { goalWarnings, type BodyGoal } from "../progress";
import { fmtKg, INPUT, LABEL, type RunBody } from "./ui";

type Props = {
  subjectId: string;
  goal: BodyGoal | null;
  currentKg: number | null;
  heightCm: number | null;
  pending: boolean;
  run: RunBody;
  fieldError: (key: string) => string | undefined;
};

/** Meta de peso vigente (solo adultos): fijar, cambiar o quitar. */
export function GoalForm({ subjectId, goal, currentKg, heightCm, pending, run, fieldError }: Props) {
  const [goalWeight, setGoalWeight] = useState(goal ? String(goal.weightKg) : "");
  const [goalDate, setGoalDate] = useState(goal?.targetOn ?? "");
  const goalNumber = Number(goalWeight.replace(",", "."));
  const warnings = goalWeight.trim() !== "" && Number.isFinite(goalNumber) ? goalWarnings(goalNumber, heightCm) : [];
  const error = fieldError("weightKg") ?? fieldError("targetOn");

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => setBodyGoal({ subjectId, weightKg: goalWeight, targetOn: goalDate }), "Meta guardada.");
      }}
    >
      <h2 className="flex items-center gap-2 text-base font-semibold"><Target aria-hidden className="size-5 text-brand" /> Meta de peso</h2>
      {goal ? (
        <p className="text-sm text-neutral-600">
          Desde el {formatLongDate(goal.startOn)} con {fmtKg(goal.startWeightKg)} kg. Para empezar a contar de nuevo, quita la meta y vuelve a fijarla.
        </p>
      ) : (
        <p className="text-sm text-neutral-600">El punto de partida será el peso actual{currentKg ? ` (${fmtKg(currentKg)} kg)` : ""}.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className={LABEL}>
          Meta
          <span className="relative">
            <input inputMode="decimal" required value={goalWeight} onChange={(event) => setGoalWeight(event.target.value)}
              className={`${INPUT} pr-10`} placeholder="65" />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-neutral-400">kg</span>
          </span>
        </label>
        <label className={LABEL}>
          <span>Fecha límite <span className="font-normal text-neutral-500">(opcional)</span></span>
          <input type="date" value={goalDate} onChange={(event) => setGoalDate(event.target.value)} className={INPUT} />
        </label>
      </div>
      {warnings.map((warning) => (
        <p key={warning} className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{warning}</p>
      ))}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" pending={pending} className="flex-1">{goal ? "Actualizar meta" : "Fijar meta"}</Button>
        {goal ? (
          <Button variant="fantasma" disabled={pending}
            onClick={() => run(() => setBodyGoal({ subjectId, weightKg: null }), "Meta quitada.", () => {
              setGoalWeight("");
              setGoalDate("");
            })}>
            Quitar meta
          </Button>
        ) : null}
      </div>
    </form>
  );
}
