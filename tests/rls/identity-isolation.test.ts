import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, cleanupUsers, setupActors, type Actors } from "./helpers";
import { addDependent, expectNoEffect, IDENTITY_TABLES, identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 2 — RLS de households, household_users, people, personal_subjects y
// subject_guardians: cada cuenta solo lee lo suyo, nadie escribe directamente y ni el
// superadministrador ni `anon` leen identidades ajenas (D3).
describe("RLS de identidad y hogares", () => {
  let actors: Actors;
  let b: Identity;
  let dependent: { subjectId: string; personId: string };
  let untutored: { subjectId: string; personId: string };

  /** Filtro que localiza las filas de B (y de su dependiente) en cada tabla. */
  const filtersOfB = () =>
    ({
      households: ["id", b.householdId],
      household_users: ["household_id", b.householdId],
      people: ["household_id", b.householdId],
      personal_subjects: ["id", b.subjectId],
      subject_guardians: ["subject_id", dependent.subjectId],
    }) as const;

  beforeAll(async () => {
    actors = await setupActors("identidad");
    b = await identityOf(actors.bId);
    dependent = await addDependent(b.householdId);
    const guardian = await adminClient()
      .from("subject_guardians")
      .insert({ subject_id: dependent.subjectId, guardian_subject_id: b.subjectId });
    expect(guardian.error).toBeNull();
    untutored = await addDependent(b.householdId);
  });
  afterAll(cleanupUsers);

  // Desde la Fase 3, el tutor también lee la persona y el sujeto de quien tutela.
  it("B lee su hogar, su membresía como owner, su persona, su sujeto, su tutela y a su tutelado", async () => {
    const [household, membership, people, subject, guardians] = await Promise.all([
      actors.b.from("households").select("id"),
      actors.b.from("household_users").select("household_id, role"),
      actors.b.from("people").select("id, kind").order("kind"),
      actors.b.from("personal_subjects").select("id, kind").order("kind"),
      actors.b.from("subject_guardians").select("subject_id"),
    ]);
    expect(household.data).toEqual([{ id: b.householdId }]);
    expect(membership.data).toEqual([{ household_id: b.householdId, role: "owner" }]);
    expect(people.data).toEqual([
      { id: b.personId, kind: "account" },
      { id: dependent.personId, kind: "dependent" },
    ]);
    expect(subject.data).toEqual([
      { id: b.subjectId, kind: "account" },
      { id: dependent.subjectId, kind: "dependent" },
    ]);
    expect(guardians.data).toEqual([{ subject_id: dependent.subjectId }]);
  });

  it("el owner que no es tutor no lee el sujeto personal ni la persona del dependiente (D3)", async () => {
    const subject = await actors.b.from("personal_subjects").select("id").eq("id", untutored.subjectId);
    expect(subject.data ?? []).toHaveLength(0);
    const person = await actors.b.from("people").select("id").eq("id", untutored.personId);
    expect(person.data ?? []).toHaveLength(0);
  });

  for (const table of IDENTITY_TABLES) {
    it(`A no lee ${table} de B`, async () => {
      const [column, value] = filtersOfB()[table];
      const { data } = await actors.a.from(table).select("*").eq(column, value);
      expect(data ?? []).toHaveLength(0);
    });

    it(`el superadministrador no lee ${table} de B`, async () => {
      const [column, value] = filtersOfB()[table];
      const { data } = await actors.superadmin.from(table).select("*").eq(column, value);
      expect(data ?? []).toHaveLength(0);
    });

    it(`anon no lee ${table}`, async () => {
      const { data } = await anonClient().from(table).select("*").limit(1);
      expect(data ?? []).toHaveLength(0);
    });
  }

  it("A no puede unirse al hogar de B ni crear hogares, personas, sujetos o tutelas", async () => {
    const a = await identityOf(actors.aId);
    const attempts = await Promise.all([
      actors.a.from("households").insert({}).select(),
      actors.a.from("household_users").insert({ household_id: b.householdId, user_id: actors.aId, role: "member" }).select(),
      actors.a.from("people").insert({ household_id: a.householdId, kind: "dependent" }).select(),
      actors.a.from("personal_subjects").insert({ kind: "dependent" }).select(),
      actors.a.from("subject_guardians").insert({ subject_id: dependent.subjectId, guardian_subject_id: a.subjectId }).select(),
    ]);
    for (const attempt of attempts) {
      expect(attempt.error).not.toBeNull();
    }
    const members = await adminClient().from("household_users").select("user_id").eq("household_id", b.householdId);
    expect(members.data).toEqual([{ user_id: actors.bId }]);
  });

  it("B no puede cambiar su rol, borrar su membresía ni borrar su tutela", async () => {
    expectNoEffect(await actors.b.from("household_users").update({ role: "member" }).eq("user_id", actors.bId).select());
    expectNoEffect(await actors.b.from("household_users").delete().eq("user_id", actors.bId).select());
    expectNoEffect(await actors.b.from("subject_guardians").delete().eq("subject_id", dependent.subjectId).select());

    const admin = adminClient();
    const membership = await admin.from("household_users").select("role").eq("user_id", actors.bId).single();
    expect(membership.data?.role).toBe("owner");
    const guardians = await admin.from("subject_guardians").select("subject_id").eq("subject_id", dependent.subjectId);
    expect(guardians.data ?? []).toHaveLength(1);
  });
});
