import { afterAll, describe, expect, it } from "vitest";
import { adminClient, cleanupUsers, createTestUser, signedInClient, uniqueEmail } from "./helpers";
import { addDependent, addMember, identityOf } from "./identity-helpers";

// LIFE OS Fase 2 (revisión) — ciclo de vida de membresías, owners, tutela y provisionamiento.
// Ver docs/lifeos/fase-2-identidad.md §6.

type Snapshot = { subjects: string[]; memberships: string[]; people: string[]; households: number };

/** Estado de la identidad de una cuenta (ids ordenados) y total de hogares de la base. */
async function snapshot(userId: string): Promise<Snapshot> {
  const admin = adminClient();
  const [subjects, memberships, people, households] = await Promise.all([
    admin.from("personal_subjects").select("id").eq("account_id", userId),
    admin.from("household_users").select("household_id").eq("user_id", userId),
    admin.from("people").select("household_id").eq("user_id", userId),
    admin.from("households").select("id", { count: "exact", head: true }),
  ]);
  return {
    subjects: (subjects.data ?? []).map((row) => row.id).sort(),
    memberships: (memberships.data ?? []).map((row) => row.household_id).sort(),
    people: (people.data ?? []).map((row) => row.household_id).sort(),
    households: households.count ?? -1,
  };
}

const provision = (userId: string) => adminClient().rpc("provision_account_identity", { p_account_id: userId });

describe("ciclo de vida de la identidad", () => {
  afterAll(cleanupUsers);

  it("salir de un hogar quita la membresía y la persona, pero no el sujeto ni la cuenta", async () => {
    const [ownerId, memberId] = await Promise.all([createTestUser(uniqueEmail("vida-owner")), createTestUser(uniqueEmail("vida-member"))]);
    const owner = await identityOf(ownerId);
    const member = await identityOf(memberId);
    await addMember(owner.householdId, memberId);

    const admin = adminClient();
    expect((await admin.from("household_users").delete().eq("household_id", owner.householdId).eq("user_id", memberId)).error).toBeNull();

    expect((await admin.from("people").select("id").eq("household_id", owner.householdId).eq("user_id", memberId)).data).toHaveLength(0);
    expect((await admin.from("personal_subjects").select("id").eq("id", member.subjectId)).data).toHaveLength(1);
    expect((await admin.from("accounts").select("id").eq("id", memberId)).data).toHaveLength(1);
    expect((await snapshot(memberId)).memberships).toEqual([member.householdId]);
    expect((await admin.from("households").select("id").eq("id", owner.householdId)).data).toHaveLength(1);
  });

  it("el único owner no se puede eliminar, quitar ni degradar mientras queden members (Fase 5: transferir antes)", async () => {
    const admin = adminClient();
    const [ownerId, memberId] = await Promise.all([createTestUser(uniqueEmail("vida-solo-owner")), createTestUser(uniqueEmail("vida-queda"))]);
    const owner = await identityOf(ownerId);
    await addMember(owner.householdId, memberId);

    expect((await admin.auth.admin.deleteUser(ownerId)).error).not.toBeNull();
    const removed = await admin.from("household_users").delete().eq("household_id", owner.householdId).eq("user_id", ownerId);
    expect(removed.error?.message).toContain("ULTIMO_OWNER");
    const demoted = await admin.from("household_users").update({ role: "member" }).eq("household_id", owner.householdId).eq("user_id", ownerId);
    expect(demoted.error?.message).toContain("ULTIMO_OWNER");

    const remaining = await admin.from("household_users").select("user_id, role").eq("household_id", owner.householdId).order("role");
    expect(remaining.data).toEqual([{ user_id: ownerId, role: "owner" }, { user_id: memberId, role: "member" }]);
    // El member no gana privilegios: sigue sin poder cambiar su rol.
    const memberEmail = (await admin.from("accounts").select("email").eq("id", memberId).single()).data?.email as string;
    const asMember = await signedInClient(memberEmail);
    await asMember.from("household_users").update({ role: "owner" }).eq("household_id", owner.householdId);
    const role = await admin.from("household_users").select("role").eq("household_id", owner.householdId).eq("user_id", memberId).single();
    expect(role.data?.role).toBe("member");
  });

  it("la tutela persiste si el tutor deja después el hogar (política definitiva antes de la Fase 5)", async () => {
    const admin = adminClient();
    const [ownerId, guardianId] = await Promise.all([createTestUser(uniqueEmail("vida-hogar")), createTestUser(uniqueEmail("vida-tutor"))]);
    const owner = await identityOf(ownerId);
    const guardian = await identityOf(guardianId);
    await addMember(owner.householdId, guardianId);
    const ward = await addDependent(owner.householdId);
    expect((await admin.from("subject_guardians").insert({ subject_id: ward.subjectId, guardian_subject_id: guardian.subjectId })).error).toBeNull();

    await admin.from("household_users").delete().eq("household_id", owner.householdId).eq("user_id", guardianId);

    const relation = await admin.from("subject_guardians").select("subject_id").eq("guardian_subject_id", guardian.subjectId);
    expect(relation.data).toEqual([{ subject_id: ward.subjectId }]);
  });

  it("la tutela que persiste se puede actualizar; cambiar sus sujetos se vuelve a validar", async () => {
    const admin = adminClient();
    const [ownerId, guardianId] = await Promise.all([createTestUser(uniqueEmail("vida-hogar-2")), createTestUser(uniqueEmail("vida-tutor-2"))]);
    const owner = await identityOf(ownerId);
    const guardian = await identityOf(guardianId);
    await addMember(owner.householdId, guardianId);
    const ward = await addDependent(owner.householdId);
    const otherWard = await addDependent(owner.householdId);
    const ownWard = await addDependent(guardian.householdId);
    expect((await admin.from("subject_guardians").insert({ subject_id: ward.subjectId, guardian_subject_id: guardian.subjectId })).error).toBeNull();

    // El tutor deja el hogar del dependiente: la relación persiste.
    expect((await admin.from("household_users").delete().eq("household_id", owner.householdId).eq("user_id", guardianId)).error).toBeNull();
    const update = (values: Record<string, string>) =>
      admin.from("subject_guardians").update(values).eq("subject_id", ward.subjectId).eq("guardian_subject_id", guardian.subjectId);

    // Actualizarla sin cambiar los sujetos ya no se rechaza.
    const touched = await update({ created_at: new Date().toISOString() }).select("subject_id");
    expect(touched.error).toBeNull();
    expect(touched.data).toEqual([{ subject_id: ward.subjectId }]);

    // Representado de un hogar que ya no comparten, tutor sin cuenta o representado con cuenta: rechazados.
    expect((await update({ subject_id: otherWard.subjectId })).error?.message).toContain("TUTELA_FUERA_DEL_HOGAR");
    expect((await update({ guardian_subject_id: otherWard.subjectId })).error?.message).toContain("TUTOR_SIN_CUENTA");
    expect((await update({ subject_id: owner.subjectId })).error?.message).toContain("TUTELADO_NO_DEPENDIENTE");

    // Representado de un hogar que sí comparten: válido.
    const moved = await update({ subject_id: ownWard.subjectId }).select("subject_id");
    expect(moved.error).toBeNull();
    expect(moved.data).toEqual([{ subject_id: ownWard.subjectId }]);
  });
});

describe("integridad entre household_users y people", () => {
  afterAll(cleanupUsers);

  it("crear una membresía crea su persona, una sola vez", async () => {
    const [hostId, id] = await Promise.all([createTestUser(uniqueEmail("int-anfitrion")), createTestUser(uniqueEmail("int-miembro"))]);
    const host = await identityOf(hostId);
    await addMember(host.householdId, id);
    const people = await adminClient().from("people").select("kind").eq("household_id", host.householdId).eq("user_id", id);
    expect(people.data).toEqual([{ kind: "account" }]);
  });

  it("no se puede borrar la persona mientras exista su membresía", async () => {
    const id = await createTestUser(uniqueEmail("int-borrar"));
    const identity = await identityOf(id);
    const admin = adminClient();
    const attempt = await admin.from("people").delete().eq("id", identity.personId);
    expect(attempt.error?.message).toContain("MEMBRESIA_SIN_PERSONA");
    expect((await admin.from("people").select("id").eq("id", identity.personId)).data).toHaveLength(1);
  });

  it("no se puede desvincular la persona de su cuenta mientras exista su membresía", async () => {
    const id = await createTestUser(uniqueEmail("int-desvincular"));
    const identity = await identityOf(id);
    const admin = adminClient();
    const subject = await admin.from("personal_subjects").insert({ kind: "dependent" }).select("id").single();
    expect(subject.error).toBeNull();
    const subjectId = subject.data?.id as string;

    const attempt = await admin
      .from("people")
      .update({ kind: "dependent", user_id: null, personal_subject_id: subjectId })
      .eq("id", identity.personId);
    expect(attempt.error?.message).toContain("MEMBRESIA_SIN_PERSONA");
    const person = await admin.from("people").select("kind, user_id").eq("id", identity.personId).single();
    expect(person.data).toEqual({ kind: "account", user_id: id });
    expect((await admin.from("personal_subjects").delete().eq("id", subjectId)).error).toBeNull();
  });

  it("salir del hogar sigue eliminando la membresía y la persona juntas", async () => {
    const [hostId, id] = await Promise.all([createTestUser(uniqueEmail("int-host-salida")), createTestUser(uniqueEmail("int-salida"))]);
    const host = await identityOf(hostId);
    await addMember(host.householdId, id);
    const admin = adminClient();
    expect((await admin.from("household_users").delete().eq("household_id", host.householdId).eq("user_id", id)).error).toBeNull();
    expect((await admin.from("people").select("id").eq("household_id", host.householdId).eq("user_id", id)).data).toHaveLength(0);
  });

  it("ninguna membresía de la base queda sin persona", async () => {
    const admin = adminClient();
    const [memberships, people] = await Promise.all([
      admin.from("household_users").select("household_id, user_id"),
      admin.from("people").select("household_id, user_id").eq("kind", "account"),
    ]);
    const withPerson = new Set((people.data ?? []).map((row) => `${row.household_id}/${row.user_id}`));
    expect((memberships.data ?? []).length).toBeGreaterThan(0);
    for (const row of memberships.data ?? []) {
      expect(withPerson.has(`${row.household_id}/${row.user_id}`), `${row.household_id}/${row.user_id}`).toBe(true);
    }
  });
});

describe("provision_account_identity", () => {
  afterAll(cleanupUsers);

  it("es idempotente sobre una identidad completa", async () => {
    const id = await createTestUser(uniqueEmail("prov-completa"));
    const before = await snapshot(id);
    expect((await provision(id)).error).toBeNull();
    expect((await provision(id)).error).toBeNull();
    expect(await snapshot(id)).toEqual(before);
  });

  it("es idempotente con varias membresías: no crea hogares, membresías ni personas", async () => {
    const [hostId, id] = await Promise.all([createTestUser(uniqueEmail("prov-anfitrion")), createTestUser(uniqueEmail("prov-varios"))]);
    const host = await identityOf(hostId);
    await addMember(host.householdId, id);
    const before = await snapshot(id);
    expect(before.memberships).toHaveLength(2);
    expect(before.people).toEqual(before.memberships);

    expect((await provision(id)).error).toBeNull();
    expect((await provision(id)).error).toBeNull();
    expect(await snapshot(id)).toEqual(before);
  });

  it("repara un sujeto personal faltante sin duplicarlo", async () => {
    const id = await createTestUser(uniqueEmail("prov-sin-sujeto"));
    const before = await snapshot(id);
    await adminClient().from("personal_subjects").delete().eq("account_id", id);

    expect((await provision(id)).error).toBeNull();
    const after = await snapshot(id);
    expect(after.subjects).toHaveLength(1);
    expect({ ...after, subjects: [] }).toEqual({ ...before, subjects: [] });
  });

  it("rechaza cuentas inexistentes y no la puede ejecutar authenticated", async () => {
    const missing = await provision("00000000-0000-0000-0000-000000000000");
    expect(missing.error?.message).toContain("CUENTA_NO_ENCONTRADA");

    const email = uniqueEmail("prov-sin-permiso");
    const id = await createTestUser(email);
    const client = await signedInClient(email);
    const attempt = await client.rpc("provision_account_identity", { p_account_id: id });
    expect(attempt.error).not.toBeNull();
  });
});
