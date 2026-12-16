"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireUser } from "@/modules/auth/guards";
import { fromZodError, ok, type ActionResult } from "@/core/result";
import { purgeOrphanWardrobePhotos } from "@/modules/wardrobe/cleanup";
import {
  CoGuardianSchema,
  HouseholdIdSchema,
  HouseholdMemberSchema,
  InvitationIdSchema,
  InviteSchema,
  RenameSchema,
  sharingError,
} from "./sharing";

/**
 * Acciones de compartición (LIFE OS, Fase 5). Cada una llama a una RPC con la sesión del usuario:
 * la base decide quién puede hacer qué (owner, member, invitado) y mantiene las reglas (siempre un
 * owner, transferencia en una transacción). Aquí solo se valida la forma y se traducen los errores.
 */

type Rpc = { name: string; args: Record<string, unknown> };

async function run<S extends z.ZodType, T = null>(
  schema: S,
  input: unknown,
  toRpc: (data: z.output<S>) => Rpc,
  options: { allPaths?: boolean } = {},
): Promise<ActionResult<T>> {
  const { supabase } = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { name, args } = toRpc(parsed.data);
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    return sharingError(error);
  }
  // Cambiar de hogar cambia los datos de todas las pantallas.
  revalidatePath(options.allPaths ? "/" : "/hogar", options.allPaths ? "layout" : "page");
  return ok((data ?? null) as T);
}

/** El owner invita a una cuenta por su correo. */
export async function inviteToHousehold(input: unknown): Promise<ActionResult<string>> {
  return run(InviteSchema, input, (data) => ({
    name: "invite_to_household",
    args: { p_household_id: data.householdId, p_email: data.email },
  }));
}

export async function cancelInvitation(input: unknown): Promise<ActionResult<null>> {
  return run(InvitationIdSchema, input, (data) => ({
    name: "cancel_household_invitation",
    args: { p_invitation_id: data.invitationId },
  }));
}

/** Acepta la invitación: entra como miembro y ese hogar pasa a ser el activo. */
export async function acceptInvitation(input: unknown): Promise<ActionResult<string>> {
  return run(
    InvitationIdSchema,
    input,
    (data) => ({ name: "accept_household_invitation", args: { p_invitation_id: data.invitationId } }),
    { allPaths: true },
  );
}

export async function declineInvitation(input: unknown): Promise<ActionResult<null>> {
  return run(
    InvitationIdSchema,
    input,
    (data) => ({ name: "decline_household_invitation", args: { p_invitation_id: data.invitationId } }),
    { allPaths: true },
  );
}

/** Elige con qué hogar trabaja la cuenta (alacena, menú, compras, recetario y perfil). */
export async function setActiveHousehold(input: unknown): Promise<ActionResult<null>> {
  return run(
    HouseholdIdSchema,
    input,
    (data) => ({ name: "set_active_household", args: { p_household_id: data.householdId } }),
    { allPaths: true },
  );
}

/** Transfiere la propiedad: la cuenta elegida pasa a owner y quien la transfiere, a member. */
export async function transferOwnership(input: unknown): Promise<ActionResult<null>> {
  return run(HouseholdMemberSchema, input, (data) => ({
    name: "transfer_household_ownership",
    args: { p_household_id: data.householdId, p_new_owner: data.userId },
  }));
}

/** El owner quita a un miembro del hogar. */
export async function removeMember(input: unknown): Promise<ActionResult<null>> {
  const result = await run<typeof HouseholdMemberSchema>(HouseholdMemberSchema, input, (data) => ({
    name: "remove_household_member",
    args: { p_household_id: data.householdId, p_user_id: data.userId },
  }));
  // Un dependiente que se queda sin tutor se elimina (D7): se borran también sus fotos de ropa.
  if (result.ok) await purgeOrphanWardrobePhotos();
  return result;
}

/** La cuenta sale del hogar. El último owner no puede (debe transferir antes). */
export async function leaveHousehold(input: unknown): Promise<ActionResult<null>> {
  const result = await run<typeof HouseholdIdSchema>(
    HouseholdIdSchema,
    input,
    (data) => ({ name: "leave_household", args: { p_household_id: data.householdId } }),
    { allPaths: true },
  );
  if (result.ok) await purgeOrphanWardrobePhotos();
  return result;
}

/** El owner pone o quita (vacío) el nombre del hogar. */
export async function renameHousehold(input: unknown): Promise<ActionResult<null>> {
  return run(
    RenameSchema,
    input,
    (data) => ({ name: "rename_household", args: { p_household_id: data.householdId, p_name: data.name } }),
    { allPaths: true },
  );
}

/** Un tutor invita a otra cuenta del hogar a compartir la tutela de un integrante. */
export async function inviteCoGuardian(input: unknown): Promise<ActionResult<string>> {
  return run(CoGuardianSchema, input, (data) => ({
    name: "invite_co_guardian",
    args: { p_subject_id: data.subjectId, p_user_id: data.userId },
  }));
}

/** La cuenta invitada acepta ser cotutora: desde ahora ve y edita los datos del integrante. */
export async function acceptCoGuardian(input: unknown): Promise<ActionResult<null>> {
  return run(
    InvitationIdSchema,
    input,
    (data) => ({ name: "accept_co_guardian", args: { p_invitation_id: data.invitationId } }),
    { allPaths: true },
  );
}

/** La invitada rechaza, o un tutor cancela, una invitación de cotutela. */
export async function discardCoGuardianInvitation(input: unknown): Promise<ActionResult<null>> {
  return run(InvitationIdSchema, input, (data) => ({
    name: "discard_co_guardian_invitation",
    args: { p_invitation_id: data.invitationId },
  }));
}
