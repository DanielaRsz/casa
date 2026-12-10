import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanupUsers, setupActors, type Actors } from "./helpers";

// T018 — RLS de `saved_recipes` y `ai_usage`, y límites de `consume_ai_quota`.
describe("RLS saved_recipes y ai_usage", () => {
  let actors: Actors;
  let recipeId: string;

  beforeAll(async () => {
    actors = await setupActors("recipes");
    const recipe = await actors.b
      .from("saved_recipes")
      .insert({
        name: "Arroz rojo",
        ingredients: [{ name: "Arroz", quantity: 200, unit: "g" }],
        steps: ["Lavar el arroz.", "Freír y cocer."],
        servings: 2,
      })
      .select("id")
      .single();
    expect(recipe.error).toBeNull();
    recipeId = recipe.data?.id as string;
  });
  afterAll(cleanupUsers);

  it("A no lee, modifica ni borra las recetas de B", async () => {
    const read = await actors.a.from("saved_recipes").select("id").eq("id", recipeId);
    const upd = await actors.a.from("saved_recipes").update({ name: "X" }).eq("id", recipeId).select();
    const del = await actors.a.from("saved_recipes").delete().eq("id", recipeId).select();
    expect(read.data ?? []).toHaveLength(0);
    expect(upd.data ?? []).toHaveLength(0);
    expect(del.data ?? []).toHaveLength(0);
  });

  it("el superadministrador lee las recetas de B pero no las modifica", async () => {
    const read = await actors.superadmin.from("saved_recipes").select("id").eq("id", recipeId);
    const del = await actors.superadmin.from("saved_recipes").delete().eq("id", recipeId).select();
    expect(read.data).toHaveLength(1);
    expect(del.data ?? []).toHaveLength(0);
  });

  it("ai_usage no admite INSERT ni UPDATE directos", async () => {
    const ins = await actors.a
      .from("ai_usage")
      .insert({ user_id: actors.aId, day: "2026-12-04", kind: "menu", count: 0 });
    expect(ins.error).not.toBeNull();

    await actors.a.rpc("consume_ai_quota", { p_kind: "receta" });
    const upd = await actors.a.from("ai_usage").update({ count: 0 }).eq("user_id", actors.aId).select();
    expect(upd.data ?? []).toHaveLength(0);
  });

  it("A solo ve su propio uso de IA", async () => {
    await actors.b.rpc("consume_ai_quota", { p_kind: "deteccion" });
    const { data } = await actors.a.from("ai_usage").select("user_id");
    expect((data ?? []).every((row) => row.user_id === actors.aId)).toBe(true);
  });

  it("consume_ai_quota('menu') devuelve 4, 3, 2, 1, 0 y luego -1", async () => {
    const remaining: number[] = [];
    for (let i = 0; i < 6; i++) {
      const { data, error } = await actors.b.rpc("consume_ai_quota", { p_kind: "menu" });
      expect(error).toBeNull();
      remaining.push(data as number);
    }
    expect(remaining).toEqual([4, 3, 2, 1, 0, -1]);
  });
});
