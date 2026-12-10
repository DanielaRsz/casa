import { describe, expect, it } from "vitest";
import { budgetStatus } from "@/modules/shopping/lib/budget-status";

// T171 — estado del presupuesto (FR-031, FR-032).
describe("budgetStatus", () => {
  it("'ok' por debajo del 90 %", () => {
    expect(budgetStatus(134_999, 150_000)).toEqual({ status: "ok", percent: 90, overBudgetCents: 0 });
    expect(budgetStatus(0, 150_000).status).toBe("ok");
  });

  it("'ajustado' desde el 90 % hasta el 100 % inclusive", () => {
    expect(budgetStatus(135_000, 150_000).status).toBe("ajustado");
    expect(budgetStatus(150_000, 150_000)).toEqual({ status: "ajustado", percent: 100, overBudgetCents: 0 });
  });

  it("'excedido' por encima, con el excedente", () => {
    expect(budgetStatus(150_001, 150_000)).toEqual({ status: "excedido", percent: 100, overBudgetCents: 1 });
    expect(budgetStatus(180_000, 150_000).overBudgetCents).toBe(30_000);
  });
});
