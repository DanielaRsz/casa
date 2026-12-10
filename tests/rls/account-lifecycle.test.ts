import { afterAll, describe, expect, it } from "vitest";
import { adminClient, buildMenuPayload, cleanupUsers, signedInClient, TEST_PASSWORD, uniqueEmail } from "./helpers";

// T060 — ciclo de vida de la cuenta: el trigger crea sus filas y la eliminación las borra todas.
const USER_TABLES = [
  "preference_profiles",
  "pantry_items",
  "ingredient_prices",
  "menus",
  "menu_dishes",
  "shopping_items",
  "saved_recipes",
  "ai_usage",
] as const;

describe("ciclo de vida de una cuenta", () => {
  afterAll(cleanupUsers);

  it("createUser crea accounts (must_change_password=true) y un perfil vacío para su hogar", async () => {
    const admin = adminClient();
    const email = uniqueEmail("ciclo-alta");
    const { data, error } = await admin.auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true });
    expect(error).toBeNull();
    const id = data.user?.id as string;

    const account = await admin.from("accounts").select("*").eq("id", id).single();
    expect(account.data).toMatchObject({ email, role: "user", active: true, must_change_password: true });

    const household = await admin.from("household_users").select("household_id").eq("user_id", id).single();
    const profile = await admin.from("preference_profiles").select("*").eq("household_id", household.data?.household_id).single();
    expect(profile.data).toMatchObject({ favorite_dishes: [], budget_cents: null, household_size: null });

    await admin.auth.admin.deleteUser(id);
  });

  it("deleteUser borra en cascada todas sus filas", async () => {
    const admin = adminClient();
    const email = uniqueEmail("ciclo-baja");
    const { data } = await admin.auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true });
    const id = data.user?.id as string;
    await admin.from("accounts").update({ must_change_password: false }).eq("id", id);

    const client = await signedInClient(email);
    await client.rpc("add_pantry_items", {
      p_items: [{ name: "Arroz", normalized_name: "arroz", quantity: 1, unit: "kg" }],
      p_source: "manual",
    });
    await client.from("ingredient_prices").insert({ normalized_name: "arroz", base_unit: "kg", price_cents: 3000, source: "manual" });
    await client.rpc("create_menu", { p_menu: buildMenuPayload() });
    await client.rpc("consume_ai_quota", { p_kind: "receta" });

    const { error } = await admin.auth.admin.deleteUser(id);
    expect(error).toBeNull();

    const account = await admin.from("accounts").select("id").eq("id", id);
    expect(account.data ?? []).toHaveLength(0);
    for (const table of USER_TABLES) {
      const rows = await admin.from(table).select("user_id").eq("user_id", id);
      expect(rows.data ?? [], table).toHaveLength(0);
    }
  });
});
