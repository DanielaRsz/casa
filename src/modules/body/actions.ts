"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { mexicoCityToday } from "@/core/dates";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { requireUser } from "@/modules/auth/guards";
import { bodyGoalSchema, bodyRpcError, BODY_RPC_ERRORS, DeleteMeasurementSchema, logWeightSchema } from "./schemas";

/**
 * Acciones de Body Architect (nivel 1). Cada una llama a una RPC con la sesión del usuario: la base
 * comprueba el acceso (propio sujeto o tutor) y sincroniza el peso vigente de la ficha.
 */

function rpcError<T>(error: PostgrestError): ActionResult<T> {
  if (error.code === "PGRST202") {
    return fail("ERROR_INESPERADO", { message: "Falta aplicar en Supabase la migración 20261218000000_body_architect.sql." });
  }
  const code = bodyRpcError(error.message);
  if (code === "SUJETO_AJENO") return fail("PROHIBIDO", { message: BODY_RPC_ERRORS[code] });
  if (code === "REGISTRO_NO_ENCONTRADO") return fail("NO_ENCONTRADO", { message: BODY_RPC_ERRORS[code] });
  if (code) return fail("VALIDACION", { message: BODY_RPC_ERRORS[code] });
  return fail("ERROR_INESPERADO");
}

// El peso vigente cambia las metas del Perfil y las porciones del menú.
function revalidateBody() {
  revalidatePath("/cuerpo");
  revalidatePath("/perfil");
  revalidatePath("/");
}

/** Registra (o corrige) el peso de un día. */
export async function logWeight(input: unknown): Promise<ActionResult<string>> {
  const { supabase } = await requireUser();
  const parsed = logWeightSchema(mexicoCityToday()).safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { subjectId, measuredOn, weightKg, note } = parsed.data;
  const { data, error } = await supabase.rpc("log_body_weight", {
    p_subject_id: subjectId,
    p_measured_on: measuredOn,
    p_weight_kg: weightKg,
    p_note: note,
  });
  if (error) {
    return rpcError(error);
  }
  revalidateBody();
  return ok(data as string);
}

export async function deleteMeasurement(input: unknown): Promise<ActionResult<null>> {
  const { supabase } = await requireUser();
  const parsed = DeleteMeasurementSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { error } = await supabase.rpc("delete_body_measurement", { p_id: parsed.data.id });
  if (error) {
    return rpcError(error);
  }
  revalidateBody();
  return ok(null);
}

/** Fija la meta de peso (o la quita con `weightKg: null`). */
export async function setBodyGoal(input: unknown): Promise<ActionResult<null>> {
  const { supabase } = await requireUser();
  const parsed = bodyGoalSchema(mexicoCityToday()).safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { subjectId, weightKg, targetOn } = parsed.data;
  const { error } = await supabase.rpc("set_body_goal", {
    p_subject_id: subjectId,
    p_goal_weight_kg: weightKg,
    p_target_on: targetOn,
  });
  if (error) {
    return rpcError(error);
  }
  revalidatePath("/cuerpo");
  return ok(null);
}
