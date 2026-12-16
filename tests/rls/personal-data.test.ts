import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  anonClient,
  cleanupUsers,
  createTestUser,
  setupActors,
  signedInClient,
  uniqueEmail,
  type Actors,
} from "./helpers";
import { addDependent, addMember, expectNoEffect, identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 3 — datos personales (body_profiles, person_dietary_shares): solo los lee el propio
// sujeto (su cuenta) y sus tutores; ni el owner sin tutela, ni otro miembro, ni el
// superadministrador, ni anon (D3). Solo se escriben con save_household_members.
const PERSONAL_TABLES = ["body_profiles", "person_dietary_shares"] as const;

type Member = { id: string; self: boolean; name: string; [key: string]: unknown };

async function save(client: SupabaseClient, householdId: string, members: object[]) {
  return client.rpc("save_household_members", { p_household_id: householdId, p_members: members });
}

async function list(client: SupabaseClient, householdId: string): Promise<Member[]> {
  const { data, error } = await client.rpc("list_household_members", { p_household_id: householdId });
  expect(error).toBeNull();
  return data as Member[];
}

describe("RLS de los datos personales", () => {
  let actors: Actors;
  let a: Identity;
  let memberClient: SupabaseClient;
  let memberId: string;
  let saved: Member[];

  beforeAll(async () => {
    actors = await setupActors("personales");
    a = await identityOf(actors.aId);
    const email = uniqueEmail("personales-miembro");
    memberId = await createTestUser(email);
    await addMember(a.householdId, memberId);
    memberClient = await signedInClient(email);

    const result = await save(actors.a, a.householdId, [
      { id: "m1", self: true, name: "Ana", sex: "mujer", age: 34, heightCm: 165, weightKg: 70.5, goal: "bajar-grasa",
        conditions: ["diabetes"], restrictions: ["sin cacahuate"] },
      { id: "m2", name: "Leo", sex: "hombre", age: 8, likes: ["tacos", "Tacos"] },
      { id: "m3", name: "Sofi", conditions: ["anemia"] },
    ]);
    expect(result.error).toBeNull();
    saved = await list(actors.a, a.householdId);
  });
  afterAll(cleanupUsers);

  it("la cuenta guarda y lee a sus integrantes en orden, con sus datos personales", () => {
    expect(saved.map((member) => [member.name, member.self])).toEqual([["Ana", true], ["Leo", false], ["Sofi", false]]);
    expect(saved[0]).toMatchObject({ id: a.subjectId, age: 34, heightCm: 165, weightKg: 70.5, goal: "bajar-grasa",
      conditions: ["diabetes"], restrictions: ["sin cacahuate"] });
    expect(saved[1]).toMatchObject({ sex: "hombre", age: 8, likes: ["tacos"] });
  });

  it("guarda y lee el ajuste manual de calorías; vacío o fuera de rango queda automático", async () => {
    const base = saved.map((member) => ({ ...member }));
    const withAdjust = base.map((member, index) => (index === 0 ? { ...member, kcalAdjust: -500 } : member));
    expect((await save(actors.a, a.householdId, withAdjust)).error).toBeNull();
    expect((await list(actors.a, a.householdId))[0]).toMatchObject({ kcalAdjust: -500 });

    const outOfRange = base.map((member, index) => (index === 0 ? { ...member, kcalAdjust: 5000 } : member));
    expect((await save(actors.a, a.householdId, outOfRange)).error).toBeNull();
    expect((await list(actors.a, a.householdId))[0]).not.toHaveProperty("kcalAdjust");

    expect((await save(actors.a, a.householdId, base)).error).toBeNull();
    saved = await list(actors.a, a.householdId);
    expect(saved[0]).not.toHaveProperty("kcalAdjust");
  });

  it("cada dependiente es un sujeto propio, con su persona en el hogar y la cuenta como tutora", async () => {
    const admin = adminClient();
    const leo = saved[1]!.id;
    const [subject, person, guardian] = await Promise.all([
      admin.from("personal_subjects").select("kind, display_name").eq("id", leo).single(),
      admin.from("people").select("household_id, kind, position").eq("personal_subject_id", leo).single(),
      admin.from("subject_guardians").select("guardian_subject_id").eq("subject_id", leo),
    ]);
    expect(subject.data).toEqual({ kind: "dependent", display_name: "Leo" });
    expect(person.data).toEqual({ household_id: a.householdId, kind: "dependent", position: 1 });
    expect(guardian.data).toEqual([{ guardian_subject_id: a.subjectId }]);
  });

  it("volver a guardar actualiza por id, no duplica, y quitar a alguien borra su sujeto y sus datos", async () => {
    const [ana, leo, sofi] = saved;
    const result = await save(actors.a, a.householdId, [
      { ...leo, weightKg: 30 },
      { ...ana, name: "Ana María" },
    ]);
    expect(result.error).toBeNull();
    const after = await list(actors.a, a.householdId);
    expect(after.map((member) => [member.id, member.name])).toEqual([[leo!.id, "Leo"], [ana!.id, "Ana María"]]);
    expect(after[0]).toMatchObject({ weightKg: 30 });

    const admin = adminClient();
    const [subject, body, diet] = await Promise.all([
      admin.from("personal_subjects").select("id").eq("id", sofi!.id),
      admin.from("body_profiles").select("subject_id").eq("subject_id", sofi!.id),
      admin.from("person_dietary_shares").select("subject_id").eq("subject_id", sofi!.id),
    ]);
    expect([subject.data, body.data, diet.data]).toEqual([[], [], []]);
    saved = after;
  });

  it("un id ajeno no permite tocar a otro sujeto: se crea un dependiente nuevo", async () => {
    const b = await identityOf(actors.bId);
    const bSave = await save(actors.b, b.householdId, [{ id: saved[0]!.id, name: "Intruso" }]);
    expect(bSave.error).toBeNull();
    const bList = await list(actors.b, b.householdId);
    expect(bList).toHaveLength(1);
    expect(bList[0]!.id).not.toBe(saved[0]!.id);
    expect((await list(actors.a, a.householdId)).map((member) => member.name)).toEqual(["Leo", "Ana María"]);
  });

  it("nadie más lee los datos personales: otra cuenta, el superadministrador, un miembro del hogar ni anon", async () => {
    const ids = saved.map((member) => member.id);
    const others = { b: actors.b, superadmin: actors.superadmin, member: memberClient, anon: anonClient() };
    for (const [who, client] of Object.entries(others)) {
      for (const table of PERSONAL_TABLES) {
        const { data } = await client.from(table).select("subject_id").in("subject_id", ids);
        expect(data ?? [], `${who} en ${table}`).toHaveLength(0);
      }
      const subjects = await client.from("personal_subjects").select("id").in("id", ids);
      expect(subjects.data ?? [], `${who} en personal_subjects`).toHaveLength(0);
    }
    // El miembro del hogar llama a la lectura del hogar y no ve a nadie más que a sí mismo (nada).
    expect(await list(memberClient, a.householdId)).toEqual([]);
  });

  it("el owner no lee a un dependiente de su hogar que no tutela (D3)", async () => {
    const untutored = await addDependent(a.householdId);
    const admin = adminClient();
    const body = await admin.from("body_profiles").insert({ subject_id: untutored.subjectId, age: 40 });
    expect(body.error).toBeNull();
    const read = await actors.a.from("body_profiles").select("subject_id").eq("subject_id", untutored.subjectId);
    expect(read.data ?? []).toHaveLength(0);
    expect((await list(actors.a, a.householdId)).map((member) => member.id)).not.toContain(untutored.subjectId);
  });

  it("nadie escribe directamente en las tablas personales", async () => {
    const leo = saved[0]!.id;
    for (const table of PERSONAL_TABLES) {
      const insert = await actors.a.from(table).insert({ subject_id: leo }).select();
      expect(insert.error, `insertar en ${table}`).not.toBeNull();
      expectNoEffect(await actors.a.from(table).update({ updated_at: new Date().toISOString() }).eq("subject_id", leo).select());
      expectNoEffect(await actors.a.from(table).delete().eq("subject_id", leo).select());
    }
    const stillThere = await adminClient().from("body_profiles").select("subject_id").eq("subject_id", leo);
    expect(stillThere.data).toHaveLength(1);
  });

  it("solo se guardan integrantes en un hogar propio y con datos válidos", async () => {
    const b = await identityOf(actors.bId);
    expect((await save(actors.a, b.householdId, [{ id: "x", name: "X" }])).error?.message).toBe("HOGAR_AJENO");
    expect((await save(anonClient(), a.householdId, [])).error).not.toBeNull();
    const twoSelf = await save(actors.a, a.householdId, [{ id: "x", self: true, name: "X" }, { id: "y", self: true, name: "Y" }]);
    expect(twoSelf.error?.message).toBe("INTEGRANTES_INVALIDOS");
    const nine = Array.from({ length: 9 }, (_, i) => ({ id: `n${i}`, name: `P${i}` }));
    expect((await save(actors.a, a.householdId, nine)).error?.message).toBe("INTEGRANTES_INVALIDOS");
    expect((await save(actors.a, a.householdId, [{ id: "x", name: " " }])).error?.message).toBe("INTEGRANTES_INVALIDOS");
  });

  it("los datos personales ya no se pueden guardar en preference_profiles", async () => {
    const result = await actors.a
      .from("preference_profiles")
      .update({ household_members: [{ id: "m", name: "Ana" }] })
      .eq("household_id", a.householdId);
    expect(result.error?.code).toBe("23514");
  });

  it("eliminar la cuenta de su único tutor elimina su sujeto, sus datos y a sus dependientes", async () => {
    const admin = adminClient();
    const ids = saved.map((member) => member.id);
    // A es la única owner: primero transfiere la propiedad al miembro (Fase 5).
    const transfer = await actors.a.rpc("transfer_household_ownership", { p_household_id: a.householdId, p_new_owner: memberId });
    expect(transfer.error).toBeNull();
    const deleted = await admin.auth.admin.deleteUser(actors.aId);
    expect(deleted.error).toBeNull();
    // El hogar sobrevive (queda el miembro), pero el dependiente se queda sin tutor: se elimina
    // con su persona y sus datos (decisión del 2026-12-10), aunque el hogar siga existiendo.
    const dependentIds = ids.filter((id) => id !== a.subjectId);
    const [subjects, body, dependentBody, dependentDiet, people, household] = await Promise.all([
      admin.from("personal_subjects").select("id").in("id", ids),
      admin.from("body_profiles").select("subject_id").eq("subject_id", a.subjectId),
      admin.from("body_profiles").select("subject_id").in("subject_id", dependentIds),
      admin.from("person_dietary_shares").select("subject_id").in("subject_id", dependentIds),
      admin.from("people").select("id").in("personal_subject_id", dependentIds),
      admin.from("households").select("id").eq("id", a.householdId),
    ]);
    expect(dependentIds.length).toBeGreaterThan(0);
    expect(body.data).toEqual([]);
    expect(subjects.data).toEqual([]);
    expect(dependentBody.data).toEqual([]);
    expect(dependentDiet.data).toEqual([]);
    expect(people.data).toEqual([]);
    expect(household.data).toHaveLength(1);
  });
});
