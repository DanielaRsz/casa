import { fail, ok, type ActionResult } from "@/core/result";

/**
 * Solo las cuentas del hogar pueden generar o modificar algo sobre un platillo (FR-030; LIFE OS,
 * Fase 4: los datos domésticos son del hogar). El superadministrador lo puede LEER por RLS, pero
 * nunca disparar generación ni cambios sobre datos ajenos.
 */
export function assertDishOwner(dish: { household_id: string }, householdId: string | null): ActionResult<null> {
  return householdId !== null && dish.household_id === householdId ? ok(null) : fail("PROHIBIDO");
}
