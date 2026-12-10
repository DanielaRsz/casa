import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  adminClient,
  buildMenuPayload,
  cleanupUsers,
  createTestUser,
  setupActors,
  signedInClient,
  uniqueEmail,
  type Actors,
} from "./helpers";
import { addMember, identityOf, type Identity } from "./identity-helpers";

// LIFE OS Fase 4 — los datos domésticos son del hogar (household_id): todas las cuentas del hogar
// los leen y escriben; nadie de fuera; el superadministrador solo lee (salvo preference_profiles);
// sobreviven a la cuenta que los creó mientras el hogar exista (decisión del 2026-12-09).
describe("datos domésticos compartidos por el hogar", () => {
  let actors: Actors;
  let a: Identity;
  let memberId: string;
  let member: SupabaseClient;
  let menuId: string;
  let itemId: string;

  beforeAll(async () => {
    actors = await setupActors("hogar");
    a = await identityOf(actors.aId);
    const email = uniqueEmail("hogar-miembro");
    memberId = await createTestUser(email);
    await addMember(a.householdId, memberId);
    member = await signedInClient(email);

    const menu = await actors.a.rpc("create_menu", { p_menu: buildMenuPayload() });
    expect(menu.error).toBeNull();
    menuId = menu.data as string;
    const item = await actors.a
      .from("pantry_items")
      .insert({ name: "Frijol", normalized_name: "frijol", quantity: 1, unit: "kg", source: "manual" })
      .select("id, household_id, user_id")
      .single();
    expect(item.error).toBeNull();
    expect(item.data).toMatchObject({ household_id: a.householdId, user_id: actors.aId });
    itemId = item.data?.id as string;
  });
  afterAll(cleanupUsers);

  it("lo que crea una cuenta queda en su hogar, con ella como autora (aunque intente suplantar)", async () => {
    const spoof = await actors.a
      .from("ingredient_prices")
      .insert({ user_id: actors.bId, normalized_name: "frijol", base_unit: "kg", price_cents: 4000, source: "manual" })
      .select("household_id, user_id")
      .single();
    expect(spoof.data).toEqual({ household_id: a.householdId, user_id: actors.aId });
    const menu = await adminClient().from("menus").select("household_id, user_id").eq("id", menuId).single();
    expect(menu.data).toEqual({ household_id: a.householdId, user_id: actors.aId });
    const dishes = await adminClient().from("menu_dishes").select("household_id").eq("menu_id", menuId);
    expect(new Set(dishes.data?.map((dish) => dish.household_id))).toEqual(new Set([a.householdId]));
  });

  it("otra cuenta del hogar lee y edita la alacena, el menú, las compras y los precios", async () => {
    const [pantry, menus, dishes, shopping, prices] = await Promise.all([
      member.from("pantry_items").select("id").eq("household_id", a.householdId),
      member.from("menus").select("id").eq("household_id", a.householdId),
      member.from("menu_dishes").select("id").eq("menu_id", menuId),
      member.from("shopping_items").select("id").eq("menu_id", menuId),
      member.from("ingredient_prices").select("normalized_name").eq("household_id", a.householdId),
    ]);
    expect(pantry.data).toHaveLength(1);
    expect(menus.data).toEqual([{ id: menuId }]);
    expect(dishes.data).toHaveLength(45);
    expect(shopping.data).toHaveLength(1);
    expect(prices.data).toEqual([{ normalized_name: "frijol" }]);

    const update = await member.from("pantry_items").update({ quantity: 3 }).eq("id", itemId).select("quantity, user_id").single();
    expect(update.data).toEqual({ quantity: 3, user_id: actors.aId });
    const add = await member.rpc("add_pantry_items_to", {
      p_household_id: a.householdId,
      p_items: [{ name: "Frijol", normalized_name: "frijol", quantity: 1, unit: "kg" }],
      p_source: "manual",
    });
    expect(add.error).toBeNull();
    const after = await adminClient().from("pantry_items").select("quantity").eq("id", itemId).single();
    expect(Number(after.data?.quantity)).toBe(4);

    const dish = dishes.data?.[0]?.id as string;
    expect((await member.rpc("mark_dish_cooked", { p_dish_id: dish })).error).toBeNull();
    const cooked = await adminClient().from("menu_dishes").select("cooked_at").eq("id", dish).single();
    expect(cooked.data?.cooked_at).not.toBeNull();
  });

  it("una cuenta de fuera no lee ni escribe en el hogar, ni con las RPC", async () => {
    const [pantry, menus, prices] = await Promise.all([
      actors.b.from("pantry_items").select("id").eq("household_id", a.householdId),
      actors.b.from("menus").select("id").eq("household_id", a.householdId),
      actors.b.from("ingredient_prices").select("*").eq("household_id", a.householdId),
    ]);
    expect([pantry.data, menus.data, prices.data]).toEqual([[], [], []]);
    const insert = await actors.b
      .from("pantry_items")
      .insert({ household_id: a.householdId, name: "X", normalized_name: "x", quantity: 1, unit: "kg", source: "manual" });
    expect(insert.error).not.toBeNull();
    const add = await actors.b.rpc("add_pantry_items_to", {
      p_household_id: a.householdId,
      p_items: [{ name: "X", normalized_name: "x", quantity: 1, unit: "kg" }],
      p_source: "manual",
    });
    expect(add.error?.message).toContain("HOGAR_AJENO");
    const shopping = await actors.b.rpc("replace_pending_shopping", { p_menu_id: menuId, p_items: [] });
    expect(shopping.error?.message).toContain("MENU_NO_ENCONTRADO");
    const dishes = await adminClient().from("menu_dishes").select("id").eq("menu_id", menuId).limit(1);
    const cook = await actors.b.rpc("mark_dish_cooked", { p_dish_id: dishes.data?.[0]?.id });
    expect(cook.error?.message).toContain("PLATILLO_NO_ENCONTRADO");
  });

  it("el superadministrador lee los datos domésticos pero no el perfil (gustos y restricciones) ni escribe", async () => {
    const [pantry, menus, profile] = await Promise.all([
      actors.superadmin.from("pantry_items").select("id").eq("household_id", a.householdId),
      actors.superadmin.from("menus").select("id").eq("household_id", a.householdId),
      actors.superadmin.from("preference_profiles").select("household_id").eq("household_id", a.householdId),
    ]);
    expect(pantry.data).toHaveLength(1);
    expect(menus.data).toHaveLength(1);
    expect(profile.data ?? []).toHaveLength(0);
    const update = await actors.superadmin.from("pantry_items").update({ quantity: 99 }).eq("id", itemId).select();
    expect(update.data ?? []).toHaveLength(0);
  });

  it("hay un solo menú activo por hogar, lo genere quien lo genere", async () => {
    // El miembro trabaja en su propio hogar (es owner de él): su menú no toca el de A.
    const own = await member.rpc("create_menu", { p_menu: buildMenuPayload() });
    expect(own.error).toBeNull();
    const aMenus = await adminClient().from("menus").select("id, status").eq("household_id", a.householdId);
    expect(aMenus.data).toEqual([{ id: menuId, status: "activo" }]);

    const second = await actors.a.rpc("create_menu", { p_menu: buildMenuPayload("2026-12-20") });
    expect(second.error).toBeNull();
    const after = await adminClient().from("menus").select("id, status").eq("household_id", a.householdId).eq("status", "activo");
    expect(after.data).toEqual([{ id: second.data, status: "activo" }]);
    menuId = second.data as string;
  });

  it("la base impide mezclar hogares entre menú, platillos, compras y recetas", async () => {
    const admin = adminClient();
    const b = await identityOf(actors.bId);
    const dish = await admin.from("menu_dishes").insert({
      menu_id: menuId, household_id: b.householdId, day_index: 0, meal: "desayuno", name: "Mezcla",
      ingredients: [], estimated_cost_cents: 0,
    });
    expect(dish.error).not.toBeNull();
    const line = await admin.from("shopping_items").insert({
      menu_id: menuId, household_id: b.householdId, name: "X", normalized_name: "x", quantity: 1, unit: "kg",
      price_cents: 1, price_source: "manual",
    });
    expect(line.error).not.toBeNull();
    const aDish = await admin.from("menu_dishes").select("id").eq("menu_id", menuId).limit(1).single();
    const recipe = await admin.from("saved_recipes").insert({
      household_id: b.householdId, source_dish_id: aDish.data?.id, name: "Ajena", ingredients: [], steps: [], servings: 2,
    });
    expect(recipe.error).not.toBeNull();
  });

  it("eliminar la cuenta autora conserva los datos del hogar; al irse la última cuenta, se borran", async () => {
    const admin = adminClient();
    // A es la única owner: primero transfiere la propiedad al miembro (Fase 5).
    const transfer = await actors.a.rpc("transfer_household_ownership", { p_household_id: a.householdId, p_new_owner: memberId });
    expect(transfer.error).toBeNull();
    expect((await admin.auth.admin.deleteUser(actors.aId)).error).toBeNull();
    const kept = await admin.from("pantry_items").select("user_id").eq("id", itemId).single();
    expect(kept.data).toEqual({ user_id: null });
    const menus = await admin.from("menus").select("id").eq("household_id", a.householdId);
    expect(menus.data?.length).toBeGreaterThan(0);
    const profile = await admin.from("preference_profiles").select("household_id").eq("household_id", a.householdId);
    expect(profile.data).toHaveLength(1);
    // El miembro sigue leyendo lo del hogar.
    const read = await member.from("pantry_items").select("id").eq("id", itemId);
    expect(read.data).toHaveLength(1);

    expect((await admin.from("household_users").delete().eq("household_id", a.householdId)).error).toBeNull();
    const [pantry, gone, profileGone] = await Promise.all([
      admin.from("pantry_items").select("id").eq("household_id", a.householdId),
      admin.from("menus").select("id").eq("household_id", a.householdId),
      admin.from("preference_profiles").select("household_id").eq("household_id", a.householdId),
    ]);
    expect([pantry.data, gone.data, profileGone.data]).toEqual([[], [], []]);
  });
});
