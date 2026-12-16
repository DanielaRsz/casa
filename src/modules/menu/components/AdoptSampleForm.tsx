"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { Field } from "@/core/ui/Field";
import type { ActionError } from "@/core/result";
import { adoptSampleMenu } from "../actions";
import { explainError } from "@/core/errors/explain";

type Props = { sampleId: string; today: string; maxDate: string; hasActiveMenu: boolean; blocked: boolean };

/** Fecha de inicio y botón «Usar este menú» (sin IA). */
export function AdoptSampleForm({ sampleId, today, maxDate, hasActiveMenu, blocked }: Props) {
  const router = useRouter();
  const [startDate, setStartDate] = useState(today);
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();

  function adopt() {
    setError(null);
    startTransition(async () => {
      const result = await adoptSampleMenu({ sampleId, startDate });
      if (result.ok) {
        router.push("/");
      } else {
        setError(result.error);
      }
    });
  }

  const label = (
    <>
      <CalendarCheck aria-hidden className="size-5" />
      {pending ? "Guardando…" : "Usar este menú"}
    </>
  );

  return (
    <section aria-label="Usar este menú" className="flex flex-col gap-3 border-t border-neutral-200 pt-4">
      <Field label="Fecha de inicio" name="startDate" type="date" min={today} max={maxDate} value={startDate}
        onChange={(event) => setStartDate(event.target.value)} error={error?.fieldErrors?.startDate?.[0]} />
      {error && !error.fieldErrors ? (
        <div role="alert" className="flex flex-col gap-1 rounded-xl bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium">{error.message}</p>
          <p className="text-xs text-red-700/90"><span className="font-semibold">¿Por qué pasó?</span> {explainError(error).why}</p>
          {error.code === "PERFIL_INCOMPLETO" ? <Link href="/perfil" className="font-medium underline">Completar mi perfil</Link> : null}
        </div>
      ) : null}
      {blocked ? (
        <p className="text-sm text-red-800">Este menú incluye ingredientes de tus restricciones o que no te convienen por salud; elige otro.</p>
      ) : hasActiveMenu ? (
        <ConfirmDialog triggerLabel={label} triggerVariant="primario" title="¿Reemplazar tu menú actual?"
          description="Esto reemplazará tu menú actual. El anterior quedará en el historial."
          confirmLabel="Usar este menú" onConfirm={adopt} />
      ) : (
        <Button onClick={adopt} disabled={pending}>{label}</Button>
      )}
    </section>
  );
}
