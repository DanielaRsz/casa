import { expect } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { adminClient } from "./helpers";

// Helpers de la Fase 2 de LIFE OS (identidad y hogares). Preparan datos con la service role,
// porque en esta fase `authenticated` no puede escribir en estas tablas.

export const IDENTITY_TABLES = [
  "households",
  "household_users",
  "people",
  "personal_subjects",
  "subject_guardians",
] as const;

export type Identity = {
  subjectId: string;
  householdId: string;
  personId: string;
};

/** Sujeto, hogar propio y persona que el alta creó para una cuenta. */
export async function identityOf(userId: string): Promise<Identity> {
  const admin = adminClient();
  const [subject, membership, person] = await Promise.all([
    admin.from("personal_subjects").select("id").eq("account_id", userId).single(),
    admin.from("household_users").select("household_id").eq("user_id", userId).eq("role", "owner").single(),
    admin.from("people").select("id").eq("user_id", userId).single(),
  ]);
  if (subject.error || membership.error || person.error) {
    throw new Error(`La cuenta ${userId} no tiene identidad completa.`);
  }
  return { subjectId: subject.data.id, householdId: membership.data.household_id, personId: person.data.id };
}

/** Agrega una cuenta a un hogar como `member`; la base crea su persona (trigger). */
export async function addMember(householdId: string, userId: string): Promise<void> {
  const admin = adminClient();
  const hu = await admin.from("household_users").insert({ household_id: householdId, user_id: userId, role: "member" });
  expect(hu.error).toBeNull();
  const person = await admin.from("people").select("kind").eq("household_id", householdId).eq("user_id", userId).single();
  expect(person.data).toEqual({ kind: "account" });
}

/** Crea un dependiente sin cuenta en un hogar: su sujeto personal y su persona (1:1). */
export async function addDependent(householdId: string): Promise<{ subjectId: string; personId: string }> {
  const admin = adminClient();
  const subject = await admin.from("personal_subjects").insert({ kind: "dependent" }).select("id").single();
  expect(subject.error).toBeNull();
  const subjectId = subject.data?.id as string;
  const person = await admin
    .from("people")
    .insert({ household_id: householdId, kind: "dependent", personal_subject_id: subjectId })
    .select("id")
    .single();
  expect(person.error).toBeNull();
  return { subjectId, personId: person.data?.id as string };
}

/** La operación no surtió efecto: o la base la rechazó, o no afectó ninguna fila. */
export function expectNoEffect(result: { data: unknown; error: PostgrestError | null }): void {
  if (result.error) {
    return;
  }
  expect(result.data ?? []).toHaveLength(0);
}
