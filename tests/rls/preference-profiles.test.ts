import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, cleanupUsers, createTestUser, setupActors, signedInClient, uniqueEmail, type Actors } from "./helpers";
import { addMember, identityOf, type Identity } from "./identity-helpers";

// T015 + LIFE OS Fase 4 — `preference_profiles` es uno por hogar: lo leen y editan las cuentas del
// hogar; ni otra cuenta ni el superadministrador lo leen (gustos y restricciones del hogar).
describe("RLS preference_profiles", () => {
  let actors: Actors;
  let b: Identity;
  let member: SupabaseClient;

  beforeAll(async () => {
    actors = await setupActors("profiles");
    b = await identityOf(actors.bId);
    const { error } = await actors.b
      .from("preference_profiles")
      .update({ budget_cents: 200000, household_size: 3, restrictions: ["sin cacahuate"] })
      .eq("household_id", b.householdId);
    expect(error).toBeNull();
    const email = uniqueEmail("profiles-miembro");
    await addMember(b.householdId, await createTestUser(email));
    member = await signedInClient(email);
  });
  afterAll(cleanupUsers);

  it("cada hogar tiene exactamente un perfil", async () => {
    const { data } = await adminClient().from("preference_profiles").select("household_id").eq("household_id", b.householdId);
    expect(data).toHaveLength(1);
  });

  it("A no lee ni actualiza el perfil del hogar de B", async () => {
    const read = await actors.a.from("preference_profiles").select("household_id").eq("household_id", b.householdId);
    expect(read.data ?? []).toHaveLength(0);
    const update = await actors.a.from("preference_profiles").update({ budget_cents: 1 }).eq("household_id", b.householdId).select();
    expect(update.data ?? []).toHaveLength(0);
  });

  it("otra cuenta del hogar de B lee y edita el perfil compartido", async () => {
    const read = await member.from("preference_profiles").select("budget_cents, restrictions").eq("household_id", b.householdId);
    expect(read.data).toEqual([{ budget_cents: 200000, restrictions: ["sin cacahuate"] }]);
    const update = await member.from("preference_profiles").update({ budget_cents: 210000 }).eq("household_id", b.householdId).select("budget_cents");
    expect(update.data).toEqual([{ budget_cents: 210000 }]);
  });

  it("el superadministrador no lee ni actualiza el perfil de B", async () => {
    const read = await actors.superadmin.from("preference_profiles").select("household_id").eq("household_id", b.householdId);
    expect(read.data ?? []).toHaveLength(0);
    const update = await actors.superadmin.from("preference_profiles").update({ budget_cents: 1 }).eq("household_id", b.householdId).select();
    expect(update.data ?? []).toHaveLength(0);
    const check = await adminClient().from("preference_profiles").select("budget_cents").eq("household_id", b.householdId).single();
    expect(check.data?.budget_cents).toBe(210000);
  });
});
