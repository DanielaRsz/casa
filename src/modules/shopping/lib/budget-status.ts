/** Desde este porcentaje del presupuesto se avisa que está «ajustado» (FR-032). */
export const AJUSTADO_PCT = 90;

export type BudgetStatus = {
  status: "ok" | "ajustado" | "excedido";
  /** Porcentaje del presupuesto usado, redondeado. */
  percent: number;
  /** Excedente en centavos (0 si no se excede). */
  overBudgetCents: number;
};

/** Estado del total de la lista frente al presupuesto (FR-031, FR-032). */
export function budgetStatus(totalCents: number, budgetCents: number): BudgetStatus {
  const percent = budgetCents > 0 ? Math.round((totalCents / budgetCents) * 100) : 0;
  if (totalCents > budgetCents) {
    return { status: "excedido", percent, overBudgetCents: totalCents - budgetCents };
  }
  // ×100 en enteros para evitar errores de punto flotante en el umbral exacto.
  const status = totalCents * 100 >= budgetCents * AJUSTADO_PCT ? "ajustado" : "ok";
  return { status, percent, overBudgetCents: 0 };
}
