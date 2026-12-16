import type { ActionResult } from "@/core/result";

/** Ejecuta una acción de Body Architect y muestra su resultado; `after` corre solo si salió bien. */
export type RunBody = <T>(action: () => Promise<ActionResult<T>>, success: string, after?: () => void) => void;

export const INPUT =
  "w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-base tabular-nums shadow-sm focus:outline-2 focus:outline-offset-1 focus:outline-brand";
export const LABEL = "flex flex-col gap-1.5 text-sm font-semibold text-neutral-800";

export const fmtKg = (value: number) => value.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
