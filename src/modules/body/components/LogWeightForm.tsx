"use client";

import { useState } from "react";
import { Scale } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { logWeight } from "../actions";
import { INPUT, LABEL, type RunBody } from "./ui";

type Props = {
  subjectId: string;
  today: string;
  currentKg: number | null;
  pending: boolean;
  run: RunBody;
  fieldError: (key: string) => string | undefined;
};

/** Registrar el peso de un día (por omisión, hoy). */
export function LogWeightForm({ subjectId, today, currentKg, pending, run, fieldError }: Props) {
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState("");
  const [note, setNote] = useState("");
  const error = fieldError("weightKg") ?? fieldError("measuredOn") ?? fieldError("note");

  return (
    <form
      className="card flex flex-col gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => logWeight({ subjectId, measuredOn: date, weightKg: weight, note }), "Peso registrado.", () => {
          setWeight("");
          setNote("");
        });
      }}
    >
      <h2 className="flex items-center gap-2 text-base font-semibold"><Scale aria-hidden className="size-5 text-brand" /> Registrar peso</h2>
      <div className="grid grid-cols-2 gap-2">
        <label className={LABEL}>
          Peso
          <span className="relative">
            <input inputMode="decimal" required value={weight} onChange={(event) => setWeight(event.target.value)}
              placeholder={currentKg ? String(currentKg) : "68.5"} className={`${INPUT} pr-10`}
              aria-invalid={fieldError("weightKg") ? true : undefined} />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-neutral-400">kg</span>
          </span>
        </label>
        <label className={LABEL}>
          Fecha
          <input type="date" required value={date} max={today} min="2000-01-01" onChange={(event) => setDate(event.target.value)}
            className={INPUT} aria-invalid={fieldError("measuredOn") ? true : undefined} />
        </label>
      </div>
      <label className={LABEL}>
        <span>Nota <span className="font-normal text-neutral-500">(opcional)</span></span>
        <input value={note} maxLength={140} onChange={(event) => setNote(event.target.value)} className={INPUT} placeholder="Ej. en ayunas" />
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <p className="text-xs text-neutral-500">
        Un registro por día: si ya había uno en esa fecha, se reemplaza. El último registro es el peso que usan las metas y el menú.
      </p>
      <Button type="submit" pending={pending}>Guardar peso</Button>
    </form>
  );
}
