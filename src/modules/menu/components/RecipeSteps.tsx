"use client";

import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { postJson } from "@/core/post-json";
import { RecipeTips } from "./RecipeTips";
import { StepChecklist } from "./StepChecklist";

type Props = {
  dishId: string;
  initialSteps: string[] | null;
  /** null = aún no se generan; undefined = la base de datos no guarda recomendaciones. */
  initialTips?: string[] | null | undefined;
  /** Solo lectura (superadministrador en datos ajenos): nunca llama a la IA (FR-030). */
  readOnly?: boolean;
};

type Recipe = { steps: string[]; tips: string[] };
type State =
  | { kind: "ready"; recipe: Recipe; tipsLoading: boolean }
  | { kind: "loading" }
  | { kind: "error"; message: string; recipe: Recipe | null };

/**
 * Receta paso a paso: cada paso se puede marcar como hecho y se ve el avance. Si faltan los pasos o
 * las recomendaciones, se generan una sola vez al abrir el platillo (FR-017).
 */
export function RecipeSteps({ dishId, initialSteps, initialTips, readOnly = false }: Props) {
  const hasSteps = initialSteps !== null && initialSteps.length > 0;
  const needsTips = hasSteps && initialTips === null && !readOnly;
  const [state, setState] = useState<State>(
    hasSteps ? { kind: "ready", recipe: { steps: initialSteps, tips: initialTips ?? [] }, tipsLoading: needsTips } : { kind: "loading" },
  );

  const load = useCallback(async () => {
    setState((current) =>
      current.kind === "ready" ? { ...current, tipsLoading: true } : { kind: "loading" },
    );
    const result = await postJson<{ steps: string[]; tips?: string[] }>("/api/ai/receta", { dishId });
    setState((current) => {
      if (result.ok) {
        return { kind: "ready", recipe: { steps: result.data.steps, tips: result.data.tips ?? [] }, tipsLoading: false };
      }
      // Si ya había pasos, el error solo afecta a las recomendaciones.
      return current.kind === "ready"
        ? { kind: "ready", recipe: current.recipe, tipsLoading: false }
        : { kind: "error", message: result.error.message, recipe: null };
    });
  }, [dishId]);

  useEffect(() => {
    if ((!hasSteps || needsTips) && !readOnly) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial de datos externos
      void load();
    }
  }, [hasSteps, needsTips, readOnly, load]);

  if (readOnly && !hasSteps) {
    return <p className="text-sm text-neutral-500">Pasos aún no generados por el usuario.</p>;
  }
  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-3" aria-busy>
        <p className="flex items-center gap-2 text-sm font-medium text-ai">
          <Sparkles aria-hidden className="size-4 animate-pulse" /> La IA está escribiendo tu receta…
        </p>
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="skeleton h-14 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
        <p>{state.message}</p>
        <Button variant="secundario" onClick={() => void load()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const { steps, tips } = state.recipe;
  return (
    <div className="flex flex-col gap-5">
      <StepChecklist steps={steps} />
      <RecipeTips tips={tips} loading={state.tipsLoading} />
    </div>
  );
}
