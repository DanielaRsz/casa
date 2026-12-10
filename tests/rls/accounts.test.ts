import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, cleanupUsers, setupActors, type Actors } from "./helpers";

// T014 — RLS de `accounts`: lectura propia, el superadministrador lee todo, nadie escribe.
describe("RLS accounts", () => {
  let actors: Actors;

  beforeAll(async () => {
    actors = await setupActors("accounts");
  });
  afterAll(cleanupUsers);

  it("un usuario solo lee su propia fila", async () => {
    const { data, error } = await actors.a.from("accounts").select("id");
    expect(error).toBeNull();
    expect(data?.map((r) => r.id)).toEqual([actors.aId]);
  });

  it("el superadministrador lee todas las cuentas", async () => {
    const { data, error } = await actors.superadmin
      .from("accounts")
      .select("id")
      .in("id", [actors.aId, actors.bId]);
    expect(error).toBeNull();
    expect(data).toHaveLength(2);
  });

  it("nadie puede insertar desde authenticated, ni el superadministrador", async () => {
    for (const client of [actors.a, actors.superadmin]) {
      const { error } = await client
        .from("accounts")
        .insert({ id: actors.bId, email: "x@rls.test" });
      expect(error).not.toBeNull();
    }
  });

  it("nadie puede actualizar ni borrar cuentas, ni la propia", async () => {
    for (const client of [actors.a, actors.superadmin]) {
      const upd = await client
        .from("accounts")
        .update({ role: "superadmin", active: false })
        .in("id", [actors.aId, actors.bId])
        .select();
      expect(upd.data ?? []).toHaveLength(0);

      const del = await client.from("accounts").delete().eq("id", actors.bId).select();
      expect(del.data ?? []).toHaveLength(0);
    }

    const { data } = await adminClient()
      .from("accounts")
      .select("role, active")
      .in("id", [actors.aId, actors.bId]);
    expect(data).toEqual(
      expect.arrayContaining([{ role: "user", active: true }, { role: "user", active: true }]),
    );
    expect(data).toHaveLength(2);
  });

  it("anon no lee nada", async () => {
    const { data } = await anonClient().from("accounts").select("id");
    expect(data ?? []).toHaveLength(0);
  });
});
