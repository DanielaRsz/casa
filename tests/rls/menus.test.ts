import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, buildMenuPayload, cleanupUsers, setupActors, type Actors } from "./helpers";

// T017 — RLS de `menus`, `menu_dishes` y `shopping_items`, y de sus RPC.
describe("RLS menus, menu_dishes y shopping_items", () => {
  let actors: Actors;
  let menuId: string;
  let dishId: string;
  let itemId: string;

  beforeAll(async () => {
    actors = await setupActors("menus");
    const created = await actors.b.rpc("create_menu", { p_menu: buildMenuPayload() });
    expect(created.error).toBeNull();
    menuId = created.data as string;

    const dish = await actors.b.from("menu_dishes").select("id").eq("menu_id", menuId).limit(1).single();
    const item = await actors.b.from("shopping_items").select("id").eq("menu_id", menuId).single();
    dishId = dish.data?.id as string;
    itemId = item.data?.id as string;
  });
  afterAll(cleanupUsers);

  it("A no ve el menú, los platillos ni la lista de B", async () => {
    const menus = await actors.a.from("menus").select("id").eq("id", menuId);
    const dishes = await actors.a.from("menu_dishes").select("id").eq("menu_id", menuId);
    const items = await actors.a.from("shopping_items").select("id").eq("menu_id", menuId);
    expect(menus.data ?? []).toHaveLength(0);
    expect(dishes.data ?? []).toHaveLength(0);
    expect(items.data ?? []).toHaveLength(0);
  });

  it("el superadministrador lee el menú de B en solo lectura", async () => {
    const dishes = await actors.superadmin.from("menu_dishes").select("id").eq("menu_id", menuId);
    expect(dishes.data).toHaveLength(45);

    const upd = await actors.superadmin
      .from("menu_dishes")
      .update({ recipe_steps: ["paso ajeno"] })
      .eq("id", dishId)
      .select();
    const delMenu = await actors.superadmin.from("menus").delete().eq("id", menuId).select();
    const updItem = await actors.superadmin
      .from("shopping_items")
      .update({ price_cents: 1 })
      .eq("id", itemId)
      .select();
    expect(upd.data ?? []).toHaveLength(0);
    expect(delMenu.data ?? []).toHaveLength(0);
    expect(updItem.data ?? []).toHaveLength(0);
  });

  it("A tampoco puede modificar ni borrar datos del menú de B", async () => {
    const upd = await actors.a.from("menus").update({ status: "historico" }).eq("id", menuId).select();
    const del = await actors.a.from("shopping_items").delete().eq("id", itemId).select();
    expect(upd.data ?? []).toHaveLength(0);
    expect(del.data ?? []).toHaveLength(0);
  });

  it("las RPC fallan con IDs de otro usuario, incluido el superadministrador", async () => {
    for (const client of [actors.a, actors.superadmin]) {
      const cooked = await client.rpc("mark_dish_cooked", { p_dish_id: dishId });
      const bought = await client.rpc("mark_shopping_item_purchased", { p_item_id: itemId });
      const replaced = await client.rpc("replace_pending_shopping", {
        p_menu_id: menuId,
        p_items: [],
      });
      expect(cooked.error).not.toBeNull();
      expect(bought.error).not.toBeNull();
      expect(replaced.error).not.toBeNull();
    }

    const admin = adminClient();
    const dish = await admin.from("menu_dishes").select("cooked_at, recipe_steps").eq("id", dishId).single();
    const item = await admin.from("shopping_items").select("purchased_at, price_cents").eq("id", itemId).single();
    expect(dish.data).toEqual({ cooked_at: null, recipe_steps: null });
    expect(item.data).toEqual({ purchased_at: null, price_cents: 30000 });
  });
});
