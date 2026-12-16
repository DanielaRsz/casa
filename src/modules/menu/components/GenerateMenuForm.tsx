"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Button, buttonClasses } from "@/core/ui/Button";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { Field } from "@/core/ui/Field";
import type { ActionError, ActionResult } from "@/core/result";
import { GenerationProgress } from "./GenerationProgress";
import { explainError } from "@/core/errors/explain";

type Props = { today: string; maxDate: string; hasActiveMenu: boolean };
type Generated = { menuId: string; unusedPantry: string[] };
type State = { kind: "idle" } | { kind: "running" } | { kind: "error"; error: ActionError } | { kind: "done"; unused: string[] };

/** Formulario de generación del menú con progreso y manejo de errores (FR-014, CL4, SC-007). */
export function GenerateMenuForm({ today, maxDate, hasActiveMenu }: Props) {
  const router = useRouter();
  const [startDate, setStartDate] = useState(today);
  const [state, setState] = useState<State>({ kind: "idle" });

  async function generate() {
    setState({ kind: "running" });
    try {
      const response = await fetch("/api/ai/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startDate }),
      });
      const result = (await response.json()) as ActionResult<Generated>;
      if (!result.ok) {
        setState({ kind: "error", error: result.error });
      } else if (result.data.unusedPantry.length > 0) {
        setState({ kind: "done", unused: result.data.unusedPantry });
      } else {
        router.push("/");
      }
    } catch {
      setState({ kind: "error", error: { code: "IA_NO_DISPONIBLE", message: "No pudimos conectar. Revisa tu internet e intenta de nuevo." } });
    }
  }

  if (state.kind === "running") {
    return <GenerationProgress />;
  }
  if (state.kind === "done") {
    return (
      <div role="status" className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">¡Tu menú está listo!</p>
        <p>No pudimos aprovechar: {state.unused.join(", ")}.</p>
        <Link href="/" className={buttonClasses("primario")}>Ver menú</Link>
      </div>
    );
  }

  const error = state.kind === "error" ? state.error : null;
  const trigger = (
    <>
      <Sparkles aria-hidden className="size-5" />
      {hasActiveMenu ? "Generar nuevo menú" : "Generar menú"}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <Field label="Fecha de inicio" name="startDate" type="date" min={today} max={maxDate} value={startDate}
        onChange={(event) => setStartDate(event.target.value)} error={error?.fieldErrors?.startDate?.[0]} />
      {error && !error.fieldErrors ? <GenerationError error={error} /> : null}
      {hasActiveMenu ? (
        <ConfirmDialog triggerLabel={trigger} triggerVariant="primario" title="¿Reemplazar tu menú actual?"
          description="Esto reemplazará tu menú actual. El anterior quedará en el historial."
          confirmLabel="Generar" onConfirm={() => void generate()} />
      ) : (
        <Button onClick={() => void generate()}>{trigger}</Button>
      )}
    </div>
  );
}

function GenerationError({ error }: { error: ActionError }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800">
      <p className="font-medium">{error.message}</p>
      <p className="text-xs text-red-700/90"><span className="font-semibold">¿Por qué pasó?</span> {explainError(error).why}</p>
      {error.code === "PERFIL_INCOMPLETO" ? (
        <Link href="/perfil" className="font-medium underline">Completar mi perfil</Link>
      ) : null}
      {error.code === "PRESUPUESTO_INSUFICIENTE" ? (
        <ul className="list-disc pl-5">
          <li><Link href="/perfil" className="underline">Sube tu presupuesto</Link>, o</li>
          <li><Link href="/alacena" className="underline">agrega a tu alacena</Link> lo que ya tienes en casa.</li>
        </ul>
      ) : null}
    </div>
  );
}
