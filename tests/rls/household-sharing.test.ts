import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, cleanupUsers, createTestUser, signedInClient, uniqueEmail } from "./helpers";
import { identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 5 — compartición: invitaciones, membresías, transferencia de propiedad (siempre hay
// un owner) y hogar activo. Ver docs/lifeos/fase-5-comparticion.md.

type Account = { id: string; email: string; client: SupabaseClient; identity: Identity };

async function account(prefix: string): Promise<Account> {
  const email = uniqueEmail(prefix);
  const id = await createTestUser(email);
  const [client, identity] = await Promise.all([signedInClient(email), identityOf(id)]);
  return { id, email, client, identity };
}

const errorOf = (result: { error: { message: string } | null }) => result.error?.message ?? null;

async function roles(householdId: string): Promise<Record<string, string>> {
  const { data } = await adminClient().from("household_users").select("user_id, role").eq("household_id", householdId);
  return Object.fromEntries((data ?? []).map((row) => [row.user_id, row.role]));
}

async function invite(owner: Account, email: string, householdId = owner.identity.householdId): Promise<string> {
  const result = await owner.client.rpc("invite_to_household", { p_household_id: householdId, p_email: email });
  expect(result.error).toBeNull();
  return result.data as string;
}

/** Invita y acepta: la cuenta queda como member del hogar del owner. */
async function join(owner: Account, guest: Account): Promise<void> {
  const id = await invite(owner, guest.email);
  expect((await guest.client.rpc("accept_household_invitation", { p_invitation_id: id })).error).toBeNull();
}

describe("compartición de hogares", () => {
  afterAll(cleanupUsers);

  describe("invitaciones", () => {
    let owner: Account;
    let guest: Account;
    let outsider: Account;

    beforeAll(async () => {
      [owner, guest, outsider] = await Promise.all([account("inv-owner"), account("inv-guest"), account("inv-fuera")]);
    });

    it("el owner invita por correo (normalizado); repetir devuelve la misma invitación", async () => {
      const id = await invite(owner, `  ${guest.email.toUpperCase()} `);
      expect(await invite(owner, guest.email)).toBe(id);
      const row = await adminClient().from("household_invitations").select("email, invited_by, household_id").eq("id", id).single();
      expect(row.data).toEqual({ email: guest.email, invited_by: owner.id, household_id: owner.identity.householdId });
    });

    it("solo el invitado la ve (con el correo de quien invita) y el owner; nadie más", async () => {
      const mine = await guest.client.rpc("my_household_invitations");
      expect(mine.data).toEqual([
        expect.objectContaining({ household_id: owner.identity.householdId, invited_by_email: owner.email, owner_emails: [owner.email] }),
      ]);
      expect((await owner.client.from("household_invitations").select("id")).data).toHaveLength(1);
      expect((await outsider.client.from("household_invitations").select("id")).data).toEqual([]);
      expect((await outsider.client.rpc("my_household_invitations")).data).toEqual([]);
    });

    it("rechaza correos inválidos, a quien ya es miembro, invitar sin ser owner y escribir directamente", async () => {
      const household = owner.identity.householdId;
      expect(errorOf(await owner.client.rpc("invite_to_household", { p_household_id: household, p_email: "no-es-correo" }))).toContain("CORREO_INVALIDO");
      expect(errorOf(await owner.client.rpc("invite_to_household", { p_household_id: household, p_email: owner.email }))).toContain("YA_ES_MIEMBRO");
      expect(errorOf(await outsider.client.rpc("invite_to_household", { p_household_id: household, p_email: "x@y.mx" }))).toContain("NO_ES_OWNER");
      const direct = await outsider.client.from("household_invitations").insert({ household_id: household, email: outsider.email });
      expect(direct.error).not.toBeNull();
    });

    it("otra cuenta no puede aceptar, rechazar ni cancelar una invitación ajena", async () => {
      const id = await invite(owner, guest.email);
      for (const rpc of ["accept_household_invitation", "decline_household_invitation", "cancel_household_invitation"]) {
        expect(errorOf(await outsider.client.rpc(rpc, { p_invitation_id: id }))).toContain("INVITACION_NO_ENCONTRADA");
      }
      expect(await roles(owner.identity.householdId)).not.toHaveProperty(outsider.id);
    });

    it("aceptar: entra como member, con su persona, y ese hogar pasa a ser el activo", async () => {
      const id = await invite(owner, guest.email);
      const accepted = await guest.client.rpc("accept_household_invitation", { p_invitation_id: id });
      expect(accepted.data).toBe(owner.identity.householdId);
      expect((await roles(owner.identity.householdId))[guest.id]).toBe("member");
      const person = await adminClient().from("people").select("kind").eq("household_id", owner.identity.householdId).eq("user_id", guest.id);
      expect(person.data).toEqual([{ kind: "account" }]);
      expect((await adminClient().from("household_invitations").select("id").eq("id", id)).data).toEqual([]);
      expect((await guest.client.rpc("current_household_id")).data).toBe(owner.identity.householdId);

      // Lo que crea a partir de ahora es del hogar activo.
      const item = await guest.client
        .from("pantry_items")
        .insert({ name: "Arroz", normalized_name: "arroz", quantity: 1, unit: "kg", source: "manual" })
        .select("household_id")
        .single();
      expect(item.data?.household_id).toBe(owner.identity.householdId);
      // Conserva su propio hogar.
      expect((await roles(guest.identity.householdId))[guest.id]).toBe("owner");
    });

    it("rechazar y cancelar eliminan la invitación sin dar acceso", async () => {
      const declined = await invite(owner, outsider.email);
      expect((await outsider.client.rpc("decline_household_invitation", { p_invitation_id: declined })).error).toBeNull();
      const cancelled = await invite(owner, outsider.email);
      expect((await owner.client.rpc("cancel_household_invitation", { p_invitation_id: cancelled })).error).toBeNull();
      expect((await adminClient().from("household_invitations").select("id").in("id", [declined, cancelled])).data).toEqual([]);
      expect(await roles(owner.identity.householdId)).not.toHaveProperty(outsider.id);
    });

    it("se puede invitar a un correo que aún no tiene cuenta; al crearse, esa cuenta la acepta", async () => {
      const email = uniqueEmail("inv-futura");
      const id = await invite(owner, email);
      const id2 = await createTestUser(email);
      const later = await signedInClient(email);
      expect((await later.rpc("accept_household_invitation", { p_invitation_id: id })).error).toBeNull();
      expect((await roles(owner.identity.householdId))[id2]).toBe("member");
    });
  });

  describe("membresías y transferencia de propiedad", () => {
    let owner: Account;
    let member: Account;
    let outsider: Account;
    let itemId: string;

    beforeAll(async () => {
      [owner, member, outsider] = await Promise.all([account("prop-owner"), account("prop-member"), account("prop-fuera")]);
      await join(owner, member);
      const saved = await owner.client.rpc("save_household_members", {
        p_household_id: owner.identity.householdId,
        p_members: [
          { id: "yo", self: true, name: "Ana", age: 34, heightCm: 165, weightKg: 70, conditions: ["diabetes"] },
          { id: "hijo", name: "Leo", age: 8 },
        ],
      });
      expect(saved.error).toBeNull();
      const item = await owner.client
        .from("pantry_items")
        .insert({ name: "Frijol", normalized_name: "frijol", quantity: 2, unit: "kg", source: "manual" })
        .select("id")
        .single();
      itemId = item.data?.id as string;
    });

    it("cada cuenta del hogar ve la lista de cuentas (correo y rol); quien no pertenece, no", async () => {
      const list = await member.client.rpc("list_household_accounts", { p_household_id: owner.identity.householdId });
      expect(list.data).toEqual([
        expect.objectContaining({ user_id: owner.id, email: owner.email, role: "owner", is_me: false }),
        expect.objectContaining({ user_id: member.id, email: member.email, role: "member", is_me: true }),
      ]);
      expect(errorOf(await outsider.client.rpc("list_household_accounts", { p_household_id: owner.identity.householdId }))).toContain("HOGAR_AJENO");
    });

    it("el último owner no puede salir; la única cuenta de un hogar tampoco", async () => {
      expect(errorOf(await owner.client.rpc("leave_household", { p_household_id: owner.identity.householdId }))).toContain("ULTIMO_OWNER");
      expect(errorOf(await outsider.client.rpc("leave_household", { p_household_id: outsider.identity.householdId }))).toContain("ULTIMO_OWNER");
      expect(await roles(outsider.identity.householdId)).toEqual({ [outsider.id]: "owner" });
    });

    it("la cuenta del último owner de un hogar con más cuentas no se puede eliminar", async () => {
      expect((await adminClient().auth.admin.deleteUser(owner.id)).error).not.toBeNull();
      expect((await adminClient().from("accounts").select("id").eq("id", owner.id)).data).toHaveLength(1);
    });

    it("solo el owner transfiere, y solo a una cuenta del hogar", async () => {
      const household = owner.identity.householdId;
      const transfer = (client: SupabaseClient, to: string) =>
        client.rpc("transfer_household_ownership", { p_household_id: household, p_new_owner: to });
      expect(errorOf(await transfer(member.client, member.id))).toContain("NO_ES_OWNER");
      expect(errorOf(await transfer(outsider.client, outsider.id))).toContain("NO_ES_OWNER");
      expect(errorOf(await transfer(owner.client, outsider.id))).toContain("MIEMBRO_NO_ENCONTRADO");
      expect(errorOf(await transfer(owner.client, owner.id))).toContain("MIEMBRO_NO_ENCONTRADO");
      expect(await roles(household)).toEqual({ [owner.id]: "owner", [member.id]: "member" });
      // Nadie cambia roles directamente.
      await member.client.from("household_users").update({ role: "owner" }).eq("household_id", household);
      expect(await roles(household)).toEqual({ [owner.id]: "owner", [member.id]: "member" });
    });

    it("transferir intercambia los roles y conserva los datos domésticos", async () => {
      const household = owner.identity.householdId;
      const result = await owner.client.rpc("transfer_household_ownership", { p_household_id: household, p_new_owner: member.id });
      expect(result.error).toBeNull();
      expect(await roles(household)).toEqual({ [owner.id]: "member", [member.id]: "owner" });
      const item = await adminClient().from("pantry_items").select("household_id, user_id, quantity").eq("id", itemId).single();
      expect(item.data).toEqual({ household_id: household, user_id: owner.id, quantity: 2 });
      expect((await member.client.from("pantry_items").select("id").eq("id", itemId)).data).toHaveLength(1);
      expect((await adminClient().from("preference_profiles").select("household_id").eq("household_id", household)).data).toHaveLength(1);
    });

    it("ser owner no da acceso a datos personales ajenos (D3)", async () => {
      const household = owner.identity.householdId;
      const [subjects, body, diet] = await Promise.all([
        member.client.from("personal_subjects").select("id").neq("account_id", member.id),
        member.client.from("body_profiles").select("subject_id"),
        member.client.from("person_dietary_shares").select("subject_id"),
      ]);
      expect(subjects.data).toEqual([]);
      expect((body.data ?? []).every((row) => row.subject_id === member.identity.subjectId)).toBe(true);
      expect((diet.data ?? []).every((row) => row.subject_id === member.identity.subjectId)).toBe(true);
      const listed = await member.client.rpc("list_household_members", { p_household_id: household });
      expect((listed.data as { name: string }[]).map((m) => m.name)).not.toContain("Ana");
      expect((listed.data as { name: string }[]).map((m) => m.name)).not.toContain("Leo");
      // La antigua owner conserva sus datos y su tutela.
      const own = await owner.client.rpc("list_household_members", { p_household_id: household });
      expect((own.data as { name: string }[]).map((m) => m.name)).toEqual(["Ana", "Leo"]);
    });

    it("el nuevo owner quita a un member; un member no quita a nadie ni se quita a un owner", async () => {
      const household = owner.identity.householdId;
      expect(errorOf(await owner.client.rpc("remove_household_member", { p_household_id: household, p_user_id: member.id }))).toContain("NO_ES_OWNER");
      expect(errorOf(await member.client.rpc("remove_household_member", { p_household_id: household, p_user_id: member.id }))).toContain("MIEMBRO_NO_ENCONTRADO");
      // Tutela a Leo en este hogar: no la pueden quitar hasta que deje de tutelarlo.
      expect(errorOf(await member.client.rpc("remove_household_member", { p_household_id: household, p_user_id: owner.id }))).toContain("TUTOR_CON_DEPENDIENTES");
      const onlyMe = await owner.client.rpc("save_household_members", {
        p_household_id: household,
        p_members: [{ id: owner.identity.subjectId, self: true, name: "Ana", age: 34, heightCm: 165, weightKg: 70 }],
      });
      expect(onlyMe.error).toBeNull();
      expect((await member.client.rpc("remove_household_member", { p_household_id: household, p_user_id: owner.id })).error).toBeNull();
      expect(await roles(household)).toEqual({ [member.id]: "owner" });
      // Quitarla no toca sus datos personales; como era su único hogar, recibe uno propio.
      expect((await adminClient().from("body_profiles").select("subject_id").eq("subject_id", owner.identity.subjectId)).data).toHaveLength(1);
      const memberships = await adminClient().from("household_users").select("household_id, role").eq("user_id", owner.id);
      expect(memberships.data).toEqual([{ household_id: expect.not.stringMatching(household), role: "owner" }]);
    });

    it("tras transferir, la cuenta antigua se puede eliminar y el hogar sigue con su owner", async () => {
      const [a, b] = await Promise.all([account("prop-baja-a"), account("prop-baja-b")]);
      await join(a, b);
      expect((await a.client.rpc("transfer_household_ownership", { p_household_id: a.identity.householdId, p_new_owner: b.id })).error).toBeNull();
      expect((await adminClient().auth.admin.deleteUser(a.id)).error).toBeNull();
      expect(await roles(a.identity.householdId)).toEqual({ [b.id]: "owner" });
    });
  });

  describe("salir de un hogar y hogar activo", () => {
    let owner: Account;
    let guest: Account;

    beforeAll(async () => {
      [owner, guest] = await Promise.all([account("activo-owner"), account("activo-guest")]);
      await join(owner, guest);
    });

    it("lista los hogares de la cuenta y marca el activo", async () => {
      const mine = await guest.client.rpc("my_households");
      const byId = Object.fromEntries((mine.data as { household_id: string }[]).map((row) => [row.household_id, row]));
      expect(byId[owner.identity.householdId]).toMatchObject({ role: "member", is_active: true, account_count: 2, owner_emails: [owner.email] });
      expect(byId[guest.identity.householdId]).toMatchObject({ role: "owner", is_active: false, account_count: 1, owner_emails: [guest.email] });
    });

    it("cambia de hogar activo solo a uno propio; no se escribe directamente", async () => {
      expect((await guest.client.rpc("set_active_household", { p_household_id: guest.identity.householdId })).error).toBeNull();
      expect((await guest.client.rpc("current_household_id")).data).toBe(guest.identity.householdId);
      const foreign = await owner.client.rpc("set_active_household", { p_household_id: guest.identity.householdId });
      expect(errorOf(foreign)).toContain("HOGAR_AJENO");
      await guest.client.from("accounts").update({ active_household_id: owner.identity.householdId }).eq("id", guest.id);
      expect((await guest.client.rpc("current_household_id")).data).toBe(guest.identity.householdId);
    });

    it("un member sale; si era su hogar activo, vuelve al criterio por omisión", async () => {
      expect((await guest.client.rpc("set_active_household", { p_household_id: owner.identity.householdId })).error).toBeNull();
      expect((await guest.client.rpc("leave_household", { p_household_id: owner.identity.householdId })).error).toBeNull();
      expect(await roles(owner.identity.householdId)).toEqual({ [owner.id]: "owner" });
      const account = await adminClient().from("accounts").select("active_household_id").eq("id", guest.id).single();
      expect(account.data?.active_household_id).toBeNull();
      expect((await guest.client.rpc("current_household_id")).data).toBe(guest.identity.householdId);
      expect(errorOf(await guest.client.rpc("leave_household", { p_household_id: owner.identity.householdId }))).toContain("HOGAR_AJENO");
    });

    it("si a una cuenta la quitan de su único hogar, recibe uno propio como owner", async () => {
      const lone = await account("activo-solo");
      await join(owner, lone);
      // Deja de tener su hogar propio (por ejemplo, lo transfirió y salió de él).
      expect((await adminClient().from("households").delete().eq("id", lone.identity.householdId)).error).toBeNull();
      expect((await owner.client.rpc("remove_household_member", { p_household_id: owner.identity.householdId, p_user_id: lone.id })).error).toBeNull();
      const memberships = await adminClient().from("household_users").select("household_id, role").eq("user_id", lone.id);
      expect(memberships.data).toHaveLength(1);
      expect(memberships.data?.[0]?.role).toBe("owner");
      expect(memberships.data?.[0]?.household_id).not.toBe(owner.identity.householdId);
    });
  });
});
