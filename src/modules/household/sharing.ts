import { z } from "zod";
import { fail, type ActionResult } from "@/core/result";

/**
 * Compartición de hogares (LIFE OS, Fase 5): tipos, validación, etiquetas y traducción de los
 * errores de las RPC (`supabase/migrations/20261215000000_comparticion.sql`) a mensajes de la app.
 */

export type HouseholdRole = "owner" | "member";

export const ROLE_LABEL: Record<HouseholdRole, string> = { owner: "Propietario", member: "Miembro" };

/** Un hogar de la cuenta con sesión (`my_households`). */
export type MyHousehold = {
  householdId: string;
  name: string | null;
  role: HouseholdRole;
  isActive: boolean;
  accountCount: number;
  ownerEmails: string[];
};

/** Una cuenta del hogar (`list_household_accounts`). Solo correo y rol: nada personal (D3). */
export type HouseholdAccount = { userId: string; email: string; role: HouseholdRole; isMe: boolean };

/** Invitación enviada por el hogar (la ve su owner). */
export type SentInvitation = { id: string; email: string; createdAt: string };

/** Invitación recibida por la cuenta con sesión (`my_household_invitations`). */
export type ReceivedInvitation = {
  id: string;
  householdId: string;
  householdName: string | null;
  invitedByEmail: string | null;
  ownerEmails: string[];
};

/** Dependiente que la cuenta tutela en el hogar activo, con sus tutores (`list_my_dependents`). */
export type MyDependent = { subjectId: string; name: string; guardianEmails: string[]; pending: { id: string; email: string }[] };

/** Invitación de cotutela recibida (`my_co_guardian_invitations`). */
export type CoGuardianInvitation = { id: string; dependentName: string | null; householdName: string | null; invitedByEmail: string | null };

const Uuid = z.uuid({ error: "Identificador no válido." });

export const InviteSchema = z.object({
  householdId: Uuid,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Escribe un correo válido." }).max(254, { error: "Correo demasiado largo." })),
});
export const HouseholdIdSchema = z.object({ householdId: Uuid });
export const InvitationIdSchema = z.object({ invitationId: Uuid });
export const HouseholdMemberSchema = z.object({ householdId: Uuid, userId: Uuid });
export const RenameSchema = z.object({
  householdId: Uuid,
  name: z.string().trim().max(40, { error: "Máximo 40 caracteres." }),
});
export const CoGuardianSchema = z.object({ subjectId: Uuid, userId: Uuid });

/** Nombre con el que se muestra un hogar: el que le puso su owner o, si no tiene, uno a partir de sus owners. */
export function householdLabel(household: Pick<MyHousehold, "role" | "ownerEmails"> & { name?: string | null }): string {
  if (household.name) {
    return household.name;
  }
  if (household.role === "owner" && household.ownerEmails.length <= 1) {
    return "Tu hogar";
  }
  return household.ownerEmails.length > 0 ? `Hogar de ${household.ownerEmails.join(" y ")}` : "Hogar compartido";
}

/** ¿La cuenta puede salir de este hogar? No si es su último owner (debe transferir antes). */
export function canLeave(household: Pick<MyHousehold, "role">, accounts: readonly HouseholdAccount[]): boolean {
  if (household.role !== "owner") {
    return true;
  }
  return accounts.some((account) => account.role === "owner" && !account.isMe);
}

const MESSAGES = {
  ULTIMO_OWNER:
    "Eres el último propietario de este hogar. Antes de salir, transfiere la propiedad a otra cuenta del hogar.",
  NO_ES_OWNER: "Solo el propietario del hogar puede hacer esto.",
  HOGAR_AJENO: "No perteneces a ese hogar.",
  MIEMBRO_NO_ENCONTRADO: "Esa cuenta ya no forma parte del hogar.",
  INVITACION_NO_ENCONTRADA: "Esa invitación ya no existe.",
  TUTOR_CON_DEPENDIENTES:
    "Esta cuenta tutela a integrantes de este hogar. Antes de salir, debe quitarlos de su lista en Perfil (si comparte su tutela, los conservan los demás tutores).",
  NO_ES_TUTOR: "Solo un tutor del integrante puede hacer esto.",
  YA_ES_TUTOR: "Esa cuenta ya es tutora de este integrante.",
  TUTELA_FUERA_DEL_HOGAR: "Esa cuenta ya no comparte hogar con el integrante.",
} as const;

/** Convierte el error de una RPC de compartición en un resultado de la app. */
export function sharingError<T = never>(error: { message?: string; code?: string } | null | undefined): ActionResult<T> {
  const message = error?.message ?? "";
  if (error?.code === "PGRST202") {
    return fail("ERROR_INESPERADO", {
      message: "Falta aplicar en Supabase la migración 20261215000000_comparticion.sql o 20261215000100_tutela_compartida.sql.",
    });
  }
  if (message.includes("CORREO_INVALIDO")) {
    return fail("VALIDACION", { fieldErrors: { email: ["Escribe un correo válido."] } });
  }
  if (message.includes("NOMBRE_INVALIDO")) {
    return fail("VALIDACION", { fieldErrors: { name: ["Máximo 40 caracteres."] } });
  }
  if (message.includes("YA_ES_MIEMBRO")) {
    return fail("VALIDACION", { fieldErrors: { email: ["Esa cuenta ya forma parte del hogar."] } });
  }
  for (const [code, text] of Object.entries(MESSAGES)) {
    if (message.includes(code)) {
      const notFound = code === "MIEMBRO_NO_ENCONTRADO" || code === "INVITACION_NO_ENCONTRADA";
      if (code === "YA_ES_TUTOR") {
        return fail("VALIDACION", { message: text });
      }
      return fail(notFound ? "NO_ENCONTRADO" : "PROHIBIDO", { message: text });
    }
  }
  return fail("ERROR_INESPERADO");
}
