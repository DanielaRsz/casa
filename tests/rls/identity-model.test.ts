import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, cleanupUsers, createTestUser, signedInClient, TEST_PASSWORD, uniqueEmail } from "./helpers";
import { addDependent, addMember, identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 2 — invariantes del modelo de identidad (docs/lifeos/fase-2-identidad.md).
describe("modelo de identidad y hogares", () => {
  let ownerId: string;
  let memberId: string;
  let outsiderId: string;
  let owner: Identity;
  let member: Identity;
  let outsider: Identity;
  let dependent: { subjectId: string; personId: string };

  beforeAll(async () => {
    [ownerId, memberId, outsiderId] = await Promise.all([
      createTestUser(uniqueEmail("modelo-owner")),
      createTestUser(uniqueEmail("modelo-member")),
      createTestUser(uniqueEmail("modelo-fuera")),
    ]);
    [owner, member, outsider] = await Promise.all([identityOf(ownerId), identityOf(memberId), identityOf(outsiderId)]);
    await addMember(owner.householdId, memberId);
    dependent = await addDependent(owner.householdId);
  });
  afterAll(cleanupUsers);

  it("el alta crea sujeto (account), hogar propio como owner y persona (account) sin sujeto directo", async () => {
    const admin = adminClient();
    const subject = await admin.from("personal_subjects").select("kind, account_id").eq("id", owner.subjectId).single();
    expect(subject.data).toEqual({ kind: "account", account_id: ownerId });
    const person = await admin.from("people").select("*").eq("id", owner.personId).single();
    expect(person.data).toMatchObject({ household_id: owner.householdId, kind: "account", user_id: ownerId, personal_subject_id: null });
  });

  it("toda cuenta existente tiene sujeto personal y al menos un hogar", async () => {
    const admin = adminClient();
    const accounts = await admin.from("accounts").select("id");
    const subjects = await admin.from("personal_subjects").select("account_id").eq("kind", "account");
    const memberships = await admin.from("household_users").select("user_id");
    const withSubject = new Set((subjects.data ?? []).map((row) => row.account_id));
    const withHousehold = new Set((memberships.data ?? []).map((row) => row.user_id));
    for (const { id } of accounts.data ?? []) {
      expect(withSubject.has(id), id).toBe(true);
      expect(withHousehold.has(id), id).toBe(true);
    }
  });

  it("una cuenta puede estar en varios hogares, pero una sola vez en cada uno", async () => {
    const admin = adminClient();
    const people = await admin.from("people").select("household_id").eq("user_id", memberId);
    expect(new Set((people.data ?? []).map((row) => row.household_id))).toEqual(new Set([member.householdId, owner.householdId]));
    const duplicate = await admin.from("people").insert({ household_id: owner.householdId, kind: "account", user_id: memberId });
    expect(duplicate.error).not.toBeNull();
  });

  it("rechaza personas incoherentes con su tipo o con la membresía", async () => {
    const admin = adminClient();
    const attempts = await Promise.all([
      // Cuenta con sujeto directo (las cuentas se resuelven por accounts).
      admin.from("people").insert({ household_id: outsider.householdId, kind: "account", user_id: outsiderId, personal_subject_id: dependent.subjectId }),
      // Dependiente sin sujeto.
      admin.from("people").insert({ household_id: owner.householdId, kind: "dependent" }),
      // Dependiente que apunta al sujeto de una cuenta.
      admin.from("people").insert({ household_id: owner.householdId, kind: "dependent", personal_subject_id: outsider.subjectId }),
      // Persona con cuenta en un hogar al que la cuenta no pertenece.
      admin.from("people").insert({ household_id: owner.householdId, kind: "account", user_id: outsiderId }),
      // Segundo hogar para el mismo dependiente (relación 1:1).
      admin.from("people").insert({ household_id: outsider.householdId, kind: "dependent", personal_subject_id: dependent.subjectId }),
    ]);
    for (const attempt of attempts) {
      expect(attempt.error).not.toBeNull();
    }
    expect(attempts[2].error?.message).toContain("PERSONA_SUJETO_INVALIDO");
  });

  it("rechaza sujetos cuyo tipo no coincide con la cuenta", async () => {
    const admin = adminClient();
    const noAccount = await admin.from("personal_subjects").insert({ kind: "account" });
    expect(noAccount.error).not.toBeNull();
    const dependentWithAccount = await admin.from("personal_subjects").insert({ kind: "dependent", account_id: outsiderId });
    expect(dependentWithAccount.error).not.toBeNull();
  });

  it("la tutela exige un tutor con cuenta, un representado dependiente y un hogar común", async () => {
    const admin = adminClient();
    const other = await addDependent(owner.householdId);
    const notAccount = await admin.from("subject_guardians").insert({ subject_id: dependent.subjectId, guardian_subject_id: other.subjectId });
    expect(notAccount.error?.message).toContain("TUTOR_SIN_CUENTA");
    // Una cuenta no puede ser representada, aunque comparta hogar con el tutor.
    const accountWard = await admin.from("subject_guardians").insert({ subject_id: owner.subjectId, guardian_subject_id: member.subjectId });
    expect(accountWard.error?.message).toContain("TUTELADO_NO_DEPENDIENTE");
    const outside = await admin.from("subject_guardians").insert({ subject_id: dependent.subjectId, guardian_subject_id: outsider.subjectId });
    expect(outside.error?.message).toContain("TUTELA_FUERA_DEL_HOGAR");
    const self = await admin.from("subject_guardians").insert({ subject_id: member.subjectId, guardian_subject_id: member.subjectId });
    expect(self.error).not.toBeNull();
    const valid = await admin.from("subject_guardians").insert({ subject_id: dependent.subjectId, guardian_subject_id: member.subjectId });
    expect(valid.error).toBeNull();
  });

  it("el tutor ve la tutela; el owner que no es tutor no la ve (D3)", async () => {
    const memberEmail = (await adminClient().from("accounts").select("email").eq("id", memberId).single()).data?.email as string;
    const ownerEmail = (await adminClient().from("accounts").select("email").eq("id", ownerId).single()).data?.email as string;
    const [asMember, asOwner] = await Promise.all([signedInClient(memberEmail), signedInClient(ownerEmail)]);
    const seenByGuardian = await asMember.from("subject_guardians").select("subject_id").eq("subject_id", dependent.subjectId);
    expect(seenByGuardian.data).toEqual([{ subject_id: dependent.subjectId }]);
    const seenByOwner = await asOwner.from("subject_guardians").select("subject_id").eq("subject_id", dependent.subjectId);
    expect(seenByOwner.data ?? []).toHaveLength(0);
    // Desde la Fase 3 (decisión del 2026-12-09), el tutor lee el sujeto que tutela; el owner, no.
    const subject = await asMember.from("personal_subjects").select("id").eq("id", dependent.subjectId);
    expect(subject.data).toEqual([{ id: dependent.subjectId }]);
    const notForOwner = await asOwner.from("personal_subjects").select("id").eq("id", dependent.subjectId);
    expect(notForOwner.data ?? []).toHaveLength(0);
  });

  it("eliminar una cuenta borra su identidad y su hogar si se queda sin cuentas (FR-002)", async () => {
    const admin = adminClient();
    const email = uniqueEmail("modelo-baja");
    const created = await admin.auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true });
    const id = created.data.user?.id as string;
    const identity = await identityOf(id);
    await addMember(identity.householdId, outsiderId);

    // Sale el member: el hogar sigue con su owner.
    await admin.from("household_users").delete().eq("household_id", identity.householdId).eq("user_id", outsiderId);
    expect((await admin.from("households").select("id").eq("id", identity.householdId)).data).toHaveLength(1);

    expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
    expect((await admin.from("personal_subjects").select("id").eq("account_id", id)).data).toHaveLength(0);
    expect((await admin.from("household_users").select("user_id").eq("user_id", id)).data).toHaveLength(0);
    expect((await admin.from("people").select("id").eq("household_id", identity.householdId)).data).toHaveLength(0);
    expect((await admin.from("households").select("id").eq("id", identity.householdId)).data).toHaveLength(0);
  });
});
