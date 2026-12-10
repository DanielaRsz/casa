import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, cleanupUsers, createTestUser, signedInClient, uniqueEmail } from "./helpers";
import { identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 5 — tutela compartida (decisiones del 2026-12-09): un tutor invita a otra cuenta
// del mismo hogar y esta acepta; todos los tutores leen y editan; quitar al dependiente de la
// lista propia solo deja la tutela propia; el tutor no sale del hogar mientras tutele en él.
// También el nombre del hogar. Ver docs/lifeos/fase-5-comparticion.md.

type Account = { id: string; email: string; client: SupabaseClient; identity: Identity };
type Member = { id: string; self: boolean; name: string; age?: number };

async function account(prefix: string): Promise<Account> {
  const email = uniqueEmail(prefix);
  const id = await createTestUser(email);
  const [client, identity] = await Promise.all([signedInClient(email), identityOf(id)]);
  return { id, email, client, identity };
}

const errorOf = (result: { error: { message: string } | null }) => result.error?.message ?? null;

async function list(client: SupabaseClient, householdId: string): Promise<Member[]> {
  const { data, error } = await client.rpc("list_household_members", { p_household_id: householdId });
  expect(error).toBeNull();
  return data as Member[];
}

describe("tutela compartida", () => {
  let ana: Account;
  let beto: Account;
  let ciro: Account;
  let household: string;
  let leoId: string;

  beforeAll(async () => {
    [ana, beto, ciro] = await Promise.all([account("tutela-ana"), account("tutela-beto"), account("tutela-ciro")]);
    household = ana.identity.householdId;
    const invitation = await ana.client.rpc("invite_to_household", { p_household_id: household, p_email: beto.email });
    expect((await beto.client.rpc("accept_household_invitation", { p_invitation_id: invitation.data })).error).toBeNull();
    const saved = await ana.client.rpc("save_household_members", {
      p_household_id: household,
      p_members: [{ id: "yo", self: true, name: "Ana" }, { id: "leo", name: "Leo", age: 8, conditions: ["anemia"] }],
    });
    expect(saved.error).toBeNull();
    leoId = (await list(ana.client, household)).find((member) => member.name === "Leo")?.id as string;
  });
  afterAll(cleanupUsers);

  it("solo un tutor invita, y solo a otra cuenta del hogar del dependiente", async () => {
    const invite = (client: SupabaseClient, to: string) => client.rpc("invite_co_guardian", { p_subject_id: leoId, p_user_id: to });
    expect(errorOf(await invite(beto.client, beto.id))).toContain("NO_ES_TUTOR");
    expect(errorOf(await invite(ciro.client, ciro.id))).toContain("NO_ES_TUTOR");
    expect(errorOf(await invite(ana.client, ciro.id))).toContain("MIEMBRO_NO_ENCONTRADO");
    expect(errorOf(await invite(ana.client, ana.id))).toContain("MIEMBRO_NO_ENCONTRADO");
    const direct = await beto.client.from("guardian_invitations").insert({ subject_id: leoId, household_id: household, user_id: beto.id });
    expect(direct.error).not.toBeNull();
    const direct2 = await beto.client.from("subject_guardians").insert({ subject_id: leoId, guardian_subject_id: beto.identity.subjectId });
    expect(direct2.error).not.toBeNull();
  });

  it("antes de aceptar, la invitada solo ve la invitación (con el nombre); no sus datos", async () => {
    const first = await ana.client.rpc("invite_co_guardian", { p_subject_id: leoId, p_user_id: beto.id });
    const again = await ana.client.rpc("invite_co_guardian", { p_subject_id: leoId, p_user_id: beto.id });
    expect(again.data).toBe(first.data);
    const mine = await beto.client.rpc("my_co_guardian_invitations");
    expect(mine.data).toEqual([expect.objectContaining({ subject_id: leoId, dependent_name: "Leo", invited_by_email: ana.email })]);
    expect((await ciro.client.rpc("my_co_guardian_invitations")).data).toEqual([]);
    expect((await ciro.client.from("guardian_invitations").select("id")).data).toEqual([]);
    expect((await beto.client.from("body_profiles").select("subject_id").eq("subject_id", leoId)).data).toEqual([]);
    expect(errorOf(await ciro.client.rpc("accept_co_guardian", { p_invitation_id: first.data }))).toContain("INVITACION_NO_ENCONTRADA");
  });

  it("al aceptar, ve y edita al dependiente; la otra tutora ve los cambios", async () => {
    const invitation = (await beto.client.rpc("my_co_guardian_invitations")).data?.[0]?.id as string;
    expect((await beto.client.rpc("accept_co_guardian", { p_invitation_id: invitation })).error).toBeNull();
    expect((await list(beto.client, household)).map((member) => member.name)).toContain("Leo");
    expect((await beto.client.from("person_dietary_shares").select("conditions").eq("subject_id", leoId).single()).data).toEqual({ conditions: ["anemia"] });

    const edit = await beto.client.rpc("save_household_members", { p_household_id: household, p_members: [{ id: leoId, name: "Leo", age: 9 }] });
    expect(edit.error).toBeNull();
    expect((await list(ana.client, household)).find((member) => member.id === leoId)?.age).toBe(9);
    const dependents = await ana.client.rpc("list_my_dependents", { p_household_id: household });
    expect(dependents.data).toEqual([expect.objectContaining({ subject_id: leoId, name: "Leo", guardian_emails: [ana.email, beto.email], pending: [] })]);
    // Ana sigue sin ver los datos personales de Beto (la cotutela no los comparte).
    expect((await ana.client.from("personal_subjects").select("id").eq("id", beto.identity.subjectId)).data).toEqual([]);
  });

  it("un tutor no sale ni lo quitan del hogar mientras tutele en él", async () => {
    expect(errorOf(await beto.client.rpc("leave_household", { p_household_id: household }))).toContain("TUTOR_CON_DEPENDIENTES");
    expect(errorOf(await ana.client.rpc("remove_household_member", { p_household_id: household, p_user_id: beto.id }))).toContain("TUTOR_CON_DEPENDIENTES");
  });

  it("quitarlo de la lista propia solo deja esa tutela; con el último tutor se elimina", async () => {
    expect((await ana.client.rpc("save_household_members", { p_household_id: household, p_members: [{ id: "yo", self: true, name: "Ana" }] })).error).toBeNull();
    expect((await list(ana.client, household)).map((member) => member.name)).toEqual(["Ana"]);
    expect((await list(beto.client, household)).map((member) => member.name)).toEqual(["Leo"]);
    expect((await adminClient().from("body_profiles").select("age").eq("subject_id", leoId).single()).data).toEqual({ age: 9 });

    expect((await beto.client.rpc("save_household_members", { p_household_id: household, p_members: [] })).error).toBeNull();
    expect((await adminClient().from("personal_subjects").select("id").eq("id", leoId)).data).toEqual([]);
    expect((await beto.client.rpc("leave_household", { p_household_id: household })).error).toBeNull();
  });

  it("la invitada rechaza y cualquier tutor cancela", async () => {
    const back = await ana.client.rpc("invite_to_household", { p_household_id: household, p_email: beto.email });
    expect((await beto.client.rpc("accept_household_invitation", { p_invitation_id: back.data })).error).toBeNull();
    await ana.client.rpc("save_household_members", { p_household_id: household, p_members: [{ id: "yo", self: true, name: "Ana" }, { id: "x", name: "Sofi" }] });
    const sofi = (await list(ana.client, household)).find((member) => member.name === "Sofi")?.id as string;
    const declined = await ana.client.rpc("invite_co_guardian", { p_subject_id: sofi, p_user_id: beto.id });
    expect((await beto.client.rpc("discard_co_guardian_invitation", { p_invitation_id: declined.data })).error).toBeNull();
    const cancelled = await ana.client.rpc("invite_co_guardian", { p_subject_id: sofi, p_user_id: beto.id });
    expect((await ana.client.rpc("list_my_dependents", { p_household_id: household })).data?.[0]?.pending).toEqual([
      { id: cancelled.data, email: beto.email },
    ]);
    expect((await ana.client.rpc("discard_co_guardian_invitation", { p_invitation_id: cancelled.data })).error).toBeNull();
    expect((await adminClient().from("subject_guardians").select("guardian_subject_id").eq("subject_id", sofi)).data).toEqual([
      { guardian_subject_id: ana.identity.subjectId },
    ]);
  });
});

describe("eliminar la cuenta de un tutor (decisión del 2026-12-10)", () => {
  afterAll(cleanupUsers);

  it("con otra tutora, el dependiente sigue con ella; sin tutores, se elimina con sus datos", async () => {
    const [eva, fer] = await Promise.all([account("tutor-borrado-eva"), account("tutor-borrado-fer")]);
    const household = eva.identity.householdId;
    const invitation = await eva.client.rpc("invite_to_household", { p_household_id: household, p_email: fer.email });
    expect((await fer.client.rpc("accept_household_invitation", { p_invitation_id: invitation.data })).error).toBeNull();
    const saved = await eva.client.rpc("save_household_members", {
      p_household_id: household,
      p_members: [{ id: "yo", self: true, name: "Eva" }, { id: "a", name: "Ari", age: 6 }, { id: "b", name: "Bea", age: 4, conditions: ["asma"] }],
    });
    expect(saved.error).toBeNull();
    const members = await list(eva.client, household);
    const ari = members.find((member) => member.name === "Ari")?.id as string;
    const bea = members.find((member) => member.name === "Bea")?.id as string;
    // Fer comparte la tutela de Ari, no la de Bea.
    const coInvite = await eva.client.rpc("invite_co_guardian", { p_subject_id: ari, p_user_id: fer.id });
    expect((await fer.client.rpc("accept_co_guardian", { p_invitation_id: coInvite.data })).error).toBeNull();

    // Eva es la owner: transfiere la propiedad antes de que el superadministrador la elimine.
    expect((await eva.client.rpc("transfer_household_ownership", { p_household_id: household, p_new_owner: fer.id })).error).toBeNull();
    const admin = adminClient();
    expect((await admin.auth.admin.deleteUser(eva.id)).error).toBeNull();

    expect((await list(fer.client, household)).map((member) => member.name)).toEqual(["Ari"]);
    expect((await admin.from("personal_subjects").select("id").in("id", [ari, bea])).data).toEqual([{ id: ari }]);
    expect((await admin.from("person_dietary_shares").select("subject_id").eq("subject_id", bea)).data).toEqual([]);
    expect((await admin.from("people").select("id").eq("personal_subject_id", bea)).data).toEqual([]);
    expect((await admin.from("households").select("id").eq("id", household)).data).toHaveLength(1);
  });
});

describe("nombre del hogar", () => {
  afterAll(cleanupUsers);

  it("solo el owner lo pone; sus cuentas y sus invitados lo ven", async () => {
    const [owner, member, guest] = await Promise.all([account("nombre-owner"), account("nombre-member"), account("nombre-guest")]);
    const household = owner.identity.householdId;
    const invitation = await owner.client.rpc("invite_to_household", { p_household_id: household, p_email: member.email });
    await member.client.rpc("accept_household_invitation", { p_invitation_id: invitation.data });

    expect((await owner.client.rpc("rename_household", { p_household_id: household, p_name: "  Casa Roma " })).error).toBeNull();
    expect(errorOf(await member.client.rpc("rename_household", { p_household_id: household, p_name: "Mía" }))).toContain("NO_ES_OWNER");
    expect(errorOf(await owner.client.rpc("rename_household", { p_household_id: household, p_name: "x".repeat(41) }))).toContain("NOMBRE_INVALIDO");

    const mine = await member.client.rpc("my_households");
    expect((mine.data as { household_id: string; name: string }[]).find((row) => row.household_id === household)?.name).toBe("Casa Roma");
    await owner.client.rpc("invite_to_household", { p_household_id: household, p_email: guest.email });
    expect((await guest.client.rpc("my_household_invitations")).data?.[0]?.household_name).toBe("Casa Roma");
    // Vacío lo quita.
    expect((await owner.client.rpc("rename_household", { p_household_id: household, p_name: " " })).error).toBeNull();
    expect((await adminClient().from("households").select("name").eq("id", household).single()).data).toEqual({ name: null });
  });
});
