import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, cleanupUsers, setupActors, type Actors } from "./helpers";
import { identityOf } from "./identity-helpers";

// T016 — RLS de `pantry_items` e `ingredient_prices`.
describe("RLS pantry_items e ingredient_prices", () => {
  let actors: Actors;
  let bItemId: string;
  let bHousehold: string;

  beforeAll(async () => {
    actors = await setupActors("pantry");
    bHousehold = (await identityOf(actors.bId)).householdId;
    const item = await actors.b
      .from("pantry_items")
      .insert({ name: "Arroz", normalized_name: "arroz", quantity: 1, unit: "kg", source: "manual" })
      .select("id")
      .single();
    expect(item.error).toBeNull();
    bItemId = item.data?.id as string;

    const price = await actors.b.from("ingredient_prices").insert({
      normalized_name: "arroz",
      base_unit: "kg",
      price_cents: 3000,
      source: "ticket",
    });
    expect(price.error).toBeNull();
  });
  afterAll(cleanupUsers);

  const intruders = (): Array<[string, SupabaseClient]> => [
    ["A", actors.a],
    ["superadministrador", actors.superadmin],
  ];

  it("A no puede leer la alacena ni los precios de B", async () => {
    const items = await actors.a.from("pantry_items").select("id").eq("user_id", actors.bId);
    const prices = await actors.a.from("ingredient_prices").select("*").eq("user_id", actors.bId);
    expect(items.data ?? []).toHaveLength(0);
    expect(prices.data ?? []).toHaveLength(0);
  });

  it("el superadministrador sí puede leer la alacena y los precios de B", async () => {
    const items = await actors.superadmin.from("pantry_items").select("id").eq("user_id", actors.bId);
    const prices = await actors.superadmin
      .from("ingredient_prices")
      .select("price_cents")
      .eq("user_id", actors.bId);
    expect(items.data).toHaveLength(1);
    expect(prices.data).toEqual([{ price_cents: 3000 }]);
  });

  // Fase 4: los datos son del hogar; lo que se protege es el household_id de B.
  it("nadie ajeno puede insertar filas en el hogar de B", async () => {
    for (const [, client] of intruders()) {
      const item = await client.from("pantry_items").insert({
        household_id: bHousehold,
        name: "Intruso",
        normalized_name: "intruso",
        quantity: 1,
        unit: "pieza",
        source: "manual",
      });
      const price = await client.from("ingredient_prices").insert({
        household_id: bHousehold,
        normalized_name: "intruso",
        base_unit: "pieza",
        price_cents: 1,
        source: "manual",
      });
      expect(item.error).not.toBeNull();
      expect(price.error).not.toBeNull();
    }
  });

  it("nadie ajeno puede actualizar ni borrar filas de B", async () => {
    for (const [, client] of intruders()) {
      const upd = await client.from("pantry_items").update({ quantity: 99 }).eq("id", bItemId).select();
      const del = await client.from("pantry_items").delete().eq("id", bItemId).select();
      const updPrice = await client
        .from("ingredient_prices")
        .update({ price_cents: 1 })
        .eq("user_id", actors.bId)
        .select();
      const delPrice = await client
        .from("ingredient_prices")
        .delete()
        .eq("user_id", actors.bId)
        .select();
      expect(upd.data ?? []).toHaveLength(0);
      expect(del.data ?? []).toHaveLength(0);
      expect(updPrice.data ?? []).toHaveLength(0);
      expect(delPrice.data ?? []).toHaveLength(0);
    }

    const admin = adminClient();
    const item = await admin.from("pantry_items").select("quantity").eq("id", bItemId).single();
    const price = await admin
      .from("ingredient_prices")
      .select("price_cents")
      .eq("user_id", actors.bId)
      .single();
    expect(Number(item.data?.quantity)).toBe(1);
    expect(price.data?.price_cents).toBe(3000);
  });
});
