"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Info } from "lucide-react";
import type { ActionError } from "@/core/result";
import { canHaveGoal, computeProgress, type Measurement } from "../progress";
import type { BodyProfile, BodySubject } from "../queries";
import { GoalForm } from "./GoalForm";
import { LogWeightForm } from "./LogWeightForm";
import { MeasurementHistory } from "./MeasurementHistory";
import { ProgressCard } from "./ProgressCard";
import type { RunBody } from "./ui";
import { WeightChart } from "./WeightChart";

type Props = {
  subject: BodySubject;
  profile: BodyProfile | null;
  measurements: Measurement[];
  /** «Hoy» de la Ciudad de México (YYYY-MM-DD), calculado en el servidor. */
  today: string;
};

/** Body Architect (nivel 1): registrar peso, ver progreso y gráfica, fijar meta e historial. */
export function BodyArchitect({ subject, profile, measurements, today }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<ActionError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const age = profile?.age ?? null;
  const minor = age !== null && age < 18;
  const adultGoal = canHaveGoal(age);
  const goal = adultGoal ? (profile?.goal ?? null) : null;
  const progress = computeProgress(measurements, goal, today);
  const currentKg = progress.currentKg ?? profile?.weightKg ?? null;

  const run: RunBody = (action, success, after) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(success);
      after?.();
      router.refresh();
    });
  };
  const fieldError = (key: string) => error?.fieldErrors?.[key]?.[0];

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite" className="contents">
        {error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p> : null}
        {notice ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
      </div>

      {measurements.length > 0 ? <ProgressCard progress={progress} minor={!adultGoal} /> : null}

      <LogWeightForm subjectId={subject.id} today={today} currentKg={currentKg} pending={pending} run={run} fieldError={fieldError} />

      {measurements.length > 0 ? (
        <section className="card flex flex-col gap-2 p-4" aria-labelledby="grafica-peso">
          <h2 id="grafica-peso" className="text-base font-semibold">Tendencia</h2>
          <WeightChart measurements={measurements} goalKg={goal?.weightKg ?? null} />
        </section>
      ) : (
        <p className="card p-4 text-sm text-neutral-600">Aún no hay registros. Registra el peso para empezar el historial.</p>
      )}

      {minor ? (
        <p className="flex gap-2 rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          En menores de edad solo se registra el peso, sin metas de pérdida ni fechas: el crecimiento cambia el peso sano.
          Consulta con su pediatra cómo va su desarrollo.
        </p>
      ) : !adultGoal ? (
        <p className="flex gap-2 rounded-2xl bg-neutral-100 p-3 text-sm text-neutral-700">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          {profile ? "Para fijar una meta de peso registra la edad en Perfil (solo adultos)." : "Para fijar una meta de peso, agrega a esta persona en Perfil con su edad."}
        </p>
      ) : (
        <GoalForm subjectId={subject.id} goal={goal} currentKg={currentKg} heightCm={profile?.heightCm ?? null}
          pending={pending} run={run} fieldError={fieldError} />
      )}

      {measurements.length > 0 ? <MeasurementHistory measurements={measurements} pending={pending} run={run} /> : null}
    </div>
  );
}
