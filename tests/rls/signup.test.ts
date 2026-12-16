import { afterAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, uniqueEmail } from "./helpers";
import { identityOf } from "./identity-helpers";

// D9 (2026-12-10) — registro público: con `enable_signup` encendido, cualquiera crea su cuenta y
// la base le da la misma identidad que a una cuenta creada por el superadministrador.
const created: string[] = [];
afterAll(async () => {
  for (const id of created) {
    await adminClient().auth.admin.deleteUser(id);
  }
});

describe("registro público", () => {
  it("crea la cuenta como usuario normal y activo, con su sujeto, su hogar propio y su persona", async () => {
    const email = uniqueEmail("registro");
    const { data, error } = await anonClient().auth.signUp({ email, password: "Registro123" });
    expect(error).toBeNull();
    const id = data.user!.id;
    created.push(id);

    const account = await adminClient().from("accounts").select("email, role, active").eq("id", id).single();
    expect(account.data).toEqual({ email, role: "user", active: true });
    await expect(identityOf(id)).resolves.toMatchObject({ subjectId: expect.any(String) });
  });

  it("una cuenta registrada no ve datos de otras cuentas", async () => {
    const email = uniqueEmail("registro-aislado");
    const client = anonClient();
    const { data, error } = await client.auth.signUp({ email, password: "Registro123" });
    expect(error).toBeNull();
    created.push(data.user!.id);

    const accounts = await client.from("accounts").select("id");
    expect(accounts.data?.map((row) => row.id)).toEqual([data.user!.id]);
    const households = await client.from("household_users").select("user_id");
    expect(new Set(households.data?.map((row) => row.user_id))).toEqual(new Set([data.user!.id]));
  });

  it("no se puede registrar dos veces el mismo correo", async () => {
    const email = uniqueEmail("registro-doble");
    const first = await anonClient().auth.signUp({ email, password: "Registro123" });
    expect(first.error).toBeNull();
    created.push(first.data.user!.id);
    const second = await anonClient().auth.signUp({ email, password: "Registro123" });
    expect(second.error?.code).toBe("user_already_exists");
  });
});
