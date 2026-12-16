import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, mexicoCityToday } from "@/core/dates";
import { adminClient, anonClient, cleanupUsers, createTestUser, setupActors, signedInClient, uniqueEmail, type Actors } from "./helpers";
import { addDependent, addMember, expectNoEffect, identityOf, type Identity } from "./identity-helpers";

// LIFE OS — Body Architect, nivel 1 (docs/lifeos/body-architect.md): historial de peso
// (body_measurements) y meta de peso (columnas goal_* de body_profiles). Mismo acceso que
// body_profiles: el propio sujeto y sus tutores; ni otra cuenta, ni un miembro del hogar, ni el
// owner sin tutela, ni el superadministrador, ni anon. Escritura solo por RPC.

type Member = { id: string; self: boolean; name: string; weightKg?: number; [key: string]: unknown };

const today = mexicoCityToday();
const errorOf = (result: { error: { message: string } | null }) => result.error?.message ?? null;

async function save(client: SupabaseClient, householdId: string, members: object[]) {
  const result = await client.rpc("save_household_members", { p_household_id: householdId, p_members: members });
  expect(result.error).toBeNull();
}

async function list(client: SupabaseClient, householdId: string): Promise<Member[]> {
  const { data, error } = await client.rpc("list_household_members", { p_household_id: householdId });
  expect(error).toBeNull();
  return data as Member[];
}

const logWeight = (client: SupabaseClient, subjectId: string, measuredOn: string, weightKg: number, note: string | null = null) =>
  client.rpc("log_body_weight", { p_subject_id: subjectId, p_measured_on: measuredOn, p_weight_kg: weightKg, p_note: note });

const setGoal = (client: SupabaseClient, subjectId: string, weightKg: number | null, targetOn: string | null = null) =>
  client.rpc("set_body_goal", { p_subject_id: subjectId, p_goal_weight_kg: weightKg, p_target_on: targetOn });

async function history(subjectId: string) {
  const { data } = await adminClient()
    .from("body_measurements")
    .select("measured_on, weight_kg, created_by")
    .eq("subject_id", subjectId)
    .order("measured_on");
  return (data ?? []).map((row) => ({ on: row.measured_on as string, kg: Number(row.weight_kg), by: row.created_by as string | null }));
}

async function profile(subjectId: string) {
  const { data } = await adminClient()
    .from("body_profiles")
    .select("weight_kg, goal_weight_kg, goal_start_weight_kg, goal_start_on, goal_target_on")
    .eq("subject_id", subjectId)
    .maybeSingle();
  return data;
}

describe("Body Architect: historial y meta de peso", () => {
  let actors: Actors;
  let a: Identity;
  let memberClient: SupabaseClient;
  let members: Member[];
  let leoId: string;

  beforeAll(async () => {
    actors = await setupActors("cuerpo");
    a = await identityOf(actors.aId);
    const email = uniqueEmail("cuerpo-miembro");
    const memberId = await createTestUser(email);
    await addMember(a.householdId, memberId);
    memberClient = await signedInClient(email);

    await save(actors.a, a.householdId, [
      { id: "yo", self: true, name: "Ana", age: 34, heightCm: 165, weightKg: 80 },
      { id: "leo", name: "Leo", age: 8, heightCm: 130, weightKg: 30 },
    ]);
    members = await list(actors.a, a.householdId);
    leoId = members.find((member) => member.name === "Leo")!.id;
  });
  afterAll(cleanupUsers);

  it("guardar el Perfil con un peso nuevo lo registra en el historial con la fecha de hoy", async () => {
    expect(await history(a.subjectId)).toEqual([{ on: today, kg: 80, by: actors.aId }]);
    expect(await history(leoId)).toEqual([{ on: today, kg: 30, by: actors.aId }]);

    // Mismo peso: no se agrega nada. Peso distinto: se corrige el registro de hoy.
    await save(actors.a, a.householdId, members);
    expect(await history(a.subjectId)).toHaveLength(1);
    await save(actors.a, a.householdId, members.map((member) => (member.self ? { ...member, weightKg: 79.5 } : member)));
    expect(await history(a.subjectId)).toEqual([{ on: today, kg: 79.5, by: actors.aId }]);
  });

  it("el último registro (por fecha) es el peso vigente de la ficha", async () => {
    const past = addDays(today, -20);
    const id = await logWeight(actors.a, a.subjectId, past, 82.04, "  en ayunas ");
    expect(id.error).toBeNull();
    expect(Number((await profile(a.subjectId))?.weight_kg)).toBe(79.5);

    const { data } = await actors.a.from("body_measurements").select("measured_on, weight_kg, note").eq("id", id.data).single();
    expect(data).toEqual({ measured_on: past, weight_kg: 82, note: "en ayunas" });

    // Un registro por día: volver a registrar hoy reemplaza.
    expect((await logWeight(actors.a, a.subjectId, today, 79)).error).toBeNull();
    expect((await history(a.subjectId)).map((row) => [row.on, row.kg])).toEqual([[past, 82], [today, 79]]);
    expect(Number((await profile(a.subjectId))?.weight_kg)).toBe(79);
    expect((await list(actors.a, a.householdId)).find((member) => member.self)?.weightKg).toBe(79);

    // Borrar el último: el vigente pasa al anterior.
    const todayRow = await actors.a.from("body_measurements").select("id").eq("subject_id", a.subjectId).eq("measured_on", today).single();
    expect((await actors.a.rpc("delete_body_measurement", { p_id: todayRow.data?.id })).error).toBeNull();
    expect(Number((await profile(a.subjectId))?.weight_kg)).toBe(82);
  });

  it("valida fecha, peso y nota", async () => {
    expect(errorOf(await logWeight(actors.a, a.subjectId, addDays(today, 1), 70))).toContain("FECHA_INVALIDA");
    expect(errorOf(await logWeight(actors.a, a.subjectId, "1999-12-31", 70))).toContain("FECHA_INVALIDA");
    expect(errorOf(await logWeight(actors.a, a.subjectId, today, 9))).toContain("PESO_INVALIDO");
    expect(errorOf(await logWeight(actors.a, a.subjectId, today, 301))).toContain("PESO_INVALIDO");
    expect(errorOf(await logWeight(actors.a, a.subjectId, today, 70, "x".repeat(141)))).toContain("NOTA_INVALIDA");
  });

  it("meta de peso: solo adultos, parte del peso vigente y conserva el punto de partida", async () => {
    expect(errorOf(await setGoal(actors.a, leoId, 25))).toContain("META_SOLO_ADULTOS");
    expect(errorOf(await setGoal(actors.a, a.subjectId, 70, today))).toContain("FECHA_INVALIDA");

    const target = addDays(today, 90);
    expect((await setGoal(actors.a, a.subjectId, 70.04, target)).error).toBeNull();
    expect(await profile(a.subjectId)).toMatchObject({ goal_weight_kg: 70, goal_start_weight_kg: 82, goal_start_on: today, goal_target_on: target });

    // Cambiar la meta no reinicia el punto de partida; quitarla lo borra todo.
    expect((await logWeight(actors.a, a.subjectId, today, 78)).error).toBeNull();
    expect((await setGoal(actors.a, a.subjectId, 68)).error).toBeNull();
    expect(await profile(a.subjectId)).toMatchObject({ goal_weight_kg: 68, goal_start_weight_kg: 82, goal_target_on: null });
    expect((await setGoal(actors.a, a.subjectId, null)).error).toBeNull();
    expect(await profile(a.subjectId)).toMatchObject({ goal_weight_kg: null, goal_start_weight_kg: null, goal_start_on: null });

    // Volver a fijarla parte del peso de hoy.
    expect((await setGoal(actors.a, a.subjectId, 70)).error).toBeNull();
    expect(await profile(a.subjectId)).toMatchObject({ goal_start_weight_kg: 78 });
  });

  it("si el integrante pasa a ser menor de edad, se quita su meta", async () => {
    const current = await list(actors.a, a.householdId);
    await save(actors.a, a.householdId, current.map((member) => (member.self ? { ...member, age: 17 } : member)));
    expect(await profile(a.subjectId)).toMatchObject({ goal_weight_kg: null, goal_start_on: null });
    await save(actors.a, a.householdId, current);
  });

  it("nadie más lee el historial: otra cuenta, un miembro del hogar, el superadministrador ni anon", async () => {
    const ids = [a.subjectId, leoId];
    expect((await actors.a.from("body_measurements").select("id").in("subject_id", ids)).data?.length).toBeGreaterThan(0);
    const others = { b: actors.b, member: memberClient, superadmin: actors.superadmin, anon: anonClient() };
    for (const [who, client] of Object.entries(others)) {
      const { data } = await client.from("body_measurements").select("id").in("subject_id", ids);
      expect(data ?? [], who).toHaveLength(0);
      const goals = await client.from("body_profiles").select("goal_weight_kg").in("subject_id", ids);
      expect(goals.data ?? [], who).toHaveLength(0);
    }
  });

  it("nadie más registra, borra ni fija metas (tampoco el superadministrador)", async () => {
    const row = await actors.a.from("body_measurements").select("id").eq("subject_id", leoId).limit(1).single();
    for (const [who, client] of Object.entries({ b: actors.b, member: memberClient, superadmin: actors.superadmin })) {
      expect(errorOf(await logWeight(client, leoId, today, 50)), who).toContain("SUJETO_AJENO");
      expect(errorOf(await setGoal(client, a.subjectId, 50)), who).toContain("SUJETO_AJENO");
      expect(errorOf(await client.rpc("delete_body_measurement", { p_id: row.data?.id })), who).toContain("REGISTRO_NO_ENCONTRADO");
    }
    for (const rpc of [logWeight(anonClient(), leoId, today, 50), setGoal(anonClient(), leoId, 50)]) {
      expect((await rpc).error).not.toBeNull();
    }
    expect(await history(leoId)).toEqual([{ on: today, kg: 30, by: actors.aId }]);
  });

  it("el owner no registra peso de un dependiente de su hogar que no tutela (D3)", async () => {
    const untutored = await addDependent(a.householdId);
    expect(errorOf(await logWeight(actors.a, untutored.subjectId, today, 40))).toContain("SUJETO_AJENO");
    await adminClient().from("body_measurements").insert({ subject_id: untutored.subjectId, measured_on: today, weight_kg: 40 });
    expect((await actors.a.from("body_measurements").select("id").eq("subject_id", untutored.subjectId)).data).toEqual([]);
  });

  it("nadie escribe directamente en body_measurements ni en la meta", async () => {
    const insert = await actors.a.from("body_measurements").insert({ subject_id: a.subjectId, measured_on: addDays(today, -1), weight_kg: 70 }).select();
    expect(insert.error).not.toBeNull();
    expectNoEffect(await actors.a.from("body_measurements").update({ weight_kg: 50 }).eq("subject_id", a.subjectId).select());
    expectNoEffect(await actors.a.from("body_measurements").delete().eq("subject_id", a.subjectId).select());
    expectNoEffect(await actors.a.from("body_profiles").update({ goal_weight_kg: 50 }).eq("subject_id", a.subjectId).select());
  });

  it("desmarcar «Soy yo» borra la ficha y la meta, pero conserva el historial de la cuenta", async () => {
    const before = await history(a.subjectId);
    expect(before.length).toBeGreaterThan(0);
    const leo = (await list(actors.a, a.householdId)).find((member) => member.id === leoId)!;
    await save(actors.a, a.householdId, [leo]);
    expect(await profile(a.subjectId)).toBeNull();
    expect(await history(a.subjectId)).toEqual(before);
    // Sin ficha se puede seguir registrando; la meta necesita ficha.
    expect((await logWeight(actors.a, a.subjectId, today, 77)).error).toBeNull();
    expect(errorOf(await setGoal(actors.a, a.subjectId, 70))).toContain("FICHA_NO_ENCONTRADA");
  });

  it("quitar a un dependiente sin otro tutor borra su historial (cascada)", async () => {
    expect((await history(leoId)).length).toBeGreaterThan(0);
    await save(actors.a, a.householdId, [{ id: "yo", self: true, name: "Ana", age: 34 }]);
    expect(await history(leoId)).toEqual([]);
  });
});
