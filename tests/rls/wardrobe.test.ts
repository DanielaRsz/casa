import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, anonClient, cleanupUsers, createTestUser, setupActors, signedInClient, uniqueEmail, type Actors } from "./helpers";
import { addMember, expectNoEffect, identityOf, type Identity } from "./identity-helpers";

// SmartWardrobe, Nivel 1 (D8): wardrobe_items y el bucket privado `wardrobe` solo los usan el
// propio sujeto y sus tutores. Ni otro adulto del hogar, ni el owner sin tutela, ni el
// superadministrador, ni anon (D3). Tope de 300 prendas activas por sujeto en la base.

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
type Member = { id: string; self: boolean; name: string };

async function saveMembers(client: SupabaseClient, householdId: string, members: object[]): Promise<Member[]> {
  const saved = await client.rpc("save_household_members", { p_household_id: householdId, p_members: members });
  expect(saved.error).toBeNull();
  const { data, error } = await client.rpc("list_household_members", { p_household_id: householdId });
  expect(error).toBeNull();
  return data as Member[];
}

async function addItem(client: SupabaseClient, subjectId: string, name = "Playera") {
  return client.from("wardrobe_items").insert({ subject_id: subjectId, name, category: "superior" }).select("id").single();
}

async function upload(client: SupabaseClient, path: string) {
  return client.storage.from("wardrobe").upload(path, JPEG, { contentType: "image/jpeg", upsert: true });
}

async function orphanPhotos(): Promise<string[]> {
  const { data, error } = await adminClient().rpc("wardrobe_orphan_photos", { p_limit: 1000 });
  expect(error).toBeNull();
  return data as string[];
}

describe("RLS de SmartWardrobe", () => {
  let actors: Actors;
  let a: Identity;
  let member: SupabaseClient;
  let leo: string;
  let mia: string;
  let ownItem: string;
  let leoItem: string;
  let miaItem: string;

  beforeAll(async () => {
    actors = await setupActors("ropa");
    a = await identityOf(actors.aId);
    const email = uniqueEmail("ropa-miembro");
    const memberId = await createTestUser(email);
    await addMember(a.householdId, memberId);
    member = await signedInClient(email);

    // A tutela a Leo; el miembro (otro adulto del hogar) tutela a Mía. A es owner sin tutela de Mía.
    const aMembers = await saveMembers(actors.a, a.householdId, [{ id: "m1", self: true, name: "Ana" }, { id: "m2", name: "Leo" }]);
    leo = aMembers[1]!.id;
    const memberMembers = await saveMembers(member, a.householdId, [{ id: "m1", name: "Mía" }]);
    mia = memberMembers.find((entry) => entry.name === "Mía")!.id;

    ownItem = (await addItem(actors.a, a.subjectId, "Mi chamarra")).data!.id as string;
    leoItem = (await addItem(actors.a, leo, "Uniforme de Leo")).data!.id as string;
    miaItem = (await addItem(member, mia, "Vestido de Mía")).data!.id as string;
    expect([ownItem, leoItem, miaItem].every(Boolean)).toBe(true);
  });

  afterAll(async () => {
    await cleanupUsers();
    const orphans = await orphanPhotos();
    if (orphans.length > 0) await adminClient().storage.from("wardrobe").remove(orphans);
  });

  it("la cuenta lee, edita y archiva sus prendas y las de su tutelado", async () => {
    const { data } = await actors.a.from("wardrobe_items").select("id").in("id", [ownItem, leoItem, miaItem]);
    expect(data!.map((row) => row.id).sort()).toEqual([ownItem, leoItem].sort());
    const updated = await actors.a.from("wardrobe_items")
      .update({ colors: ["azul", "blanco"], seasons: ["frio"], archived_at: new Date().toISOString() })
      .eq("id", leoItem).select("id").single();
    expect(updated.error).toBeNull();
    expect((await actors.a.from("wardrobe_items").update({ archived_at: null }).eq("id", leoItem)).error).toBeNull();
  });

  it("otro adulto del hogar no ve ni toca el guardarropa propio ni el del tutelado ajeno", async () => {
    expect((await member.from("wardrobe_items").select("id").in("id", [ownItem, leoItem])).data).toEqual([]);
    expect((await addItem(member, a.subjectId)).error).not.toBeNull();
    expect((await addItem(member, leo)).error).not.toBeNull();
    expectNoEffect(await member.from("wardrobe_items").update({ name: "Hackeo" }).eq("id", leoItem).select("id"));
    expectNoEffect(await member.from("wardrobe_items").delete().eq("id", ownItem).select("id"));
  });

  it("el owner sin tutela no ve ni toca al dependiente de otro adulto", async () => {
    expect((await actors.a.from("wardrobe_items").select("id").eq("id", miaItem)).data).toEqual([]);
    expect((await addItem(actors.a, mia)).error).not.toBeNull();
    expectNoEffect(await actors.a.from("wardrobe_items").delete().eq("id", miaItem).select("id"));
    expect((await member.from("wardrobe_items").select("id").eq("id", miaItem)).data).toHaveLength(1);
  });

  it("el superadministrador, otra cuenta y anon no ven nada", async () => {
    for (const client of [actors.superadmin, actors.b]) {
      expect((await client.from("wardrobe_items").select("id").in("id", [ownItem, leoItem, miaItem])).data).toEqual([]);
      expect((await addItem(client, leo)).error).not.toBeNull();
    }
    const anon = await anonClient().from("wardrobe_items").select("id");
    expect(anon.error !== null || (anon.data ?? []).length === 0).toBe(true);
    expect((await addItem(anonClient(), a.subjectId)).error).not.toBeNull();
  });

  it("la base rechaza catálogos ajenos, cambiar de sujeto y rutas de foto distintas", async () => {
    const bad = await actors.a.from("wardrobe_items").insert({ subject_id: a.subjectId, name: "X", category: "pijama" });
    expect(bad.error?.code).toBe("23514");
    const colors = await actors.a.from("wardrobe_items").insert({ subject_id: a.subjectId, name: "X", category: "superior", colors: ["fucsia"] });
    expect(colors.error?.code).toBe("23514");
    const move = await actors.a.from("wardrobe_items").update({ subject_id: leo }).eq("id", ownItem);
    expect(move.error?.message).toContain("SUJETO_INMUTABLE");
    const path = await actors.a.from("wardrobe_items").update({ photo_path: `${leo}/${ownItem}.jpg` }).eq("id", ownItem);
    expect(path.error?.code).toBe("23514");
  });

  it("tope de 300 prendas activas por sujeto; las archivadas no cuentan", async () => {
    const subject = leo;
    const { count } = await actors.a.from("wardrobe_items").select("id", { count: "exact", head: true })
      .eq("subject_id", subject).is("archived_at", null);
    const rows = Array.from({ length: 300 - (count ?? 0) }, (_, index) => ({ subject_id: subject, name: `Prenda ${index}`, category: "accesorio" }));
    expect((await actors.a.from("wardrobe_items").insert(rows)).error).toBeNull();
    const over = await addItem(actors.a, subject, "La 301");
    expect(over.error?.message).toContain("LIMITE_PRENDAS");

    const archived = await actors.a.from("wardrobe_items")
      .insert({ subject_id: subject, name: "Archivada", category: "accesorio", archived_at: new Date().toISOString() })
      .select("id").single();
    expect(archived.error).toBeNull();
    const restore = await actors.a.from("wardrobe_items").update({ archived_at: null }).eq("id", archived.data!.id);
    expect(restore.error?.message).toContain("LIMITE_PRENDAS");

    await actors.a.from("wardrobe_items").update({ archived_at: new Date().toISOString() }).eq("id", leoItem);
    expect((await addItem(actors.a, subject, "Ahora sí cabe")).error).toBeNull();
    // Otro sujeto no se ve afectado por el tope de Leo.
    expect((await addItem(actors.a, a.subjectId, "Otra mía")).error).toBeNull();
  });

  describe("Storage: bucket privado `wardrobe`", () => {
    let ownPath: string;
    let leoPath: string;

    beforeAll(() => {
      ownPath = `${a.subjectId}/${ownItem}.jpg`;
      leoPath = `${leo}/${leoItem}.jpg`;
    });

    it("el bucket es privado", async () => {
      const { data } = await adminClient().storage.getBucket("wardrobe");
      expect(data?.public).toBe(false);
    });

    it("la cuenta sube, reemplaza y firma (1 h) la foto de su prenda y la del tutelado", async () => {
      expect((await upload(actors.a, ownPath)).error).toBeNull();
      expect((await upload(actors.a, ownPath)).error).toBeNull();
      expect((await upload(actors.a, leoPath)).error).toBeNull();
      expect((await actors.a.from("wardrobe_items").update({ photo_path: ownPath }).eq("id", ownItem)).error).toBeNull();
      expect((await actors.a.from("wardrobe_items").update({ photo_path: leoPath }).eq("id", leoItem)).error).toBeNull();
      const signed = await actors.a.storage.from("wardrobe").createSignedUrl(ownPath, 3600);
      expect(signed.error).toBeNull();
      expect(signed.data?.signedUrl).toContain("token=");
    });

    it("solo se sube a la ruta exacta de una prenda existente del mismo sujeto", async () => {
      expect((await upload(actors.a, `${a.subjectId}/${crypto.randomUUID()}.jpg`)).error).not.toBeNull();
      expect((await upload(actors.a, `${leo}/${ownItem}.jpg`)).error).not.toBeNull();
      expect((await upload(actors.a, `${a.subjectId}/otra.jpg`)).error).not.toBeNull();
      expect((await upload(actors.a, `${a.subjectId}/${ownItem}.png`)).error).not.toBeNull();
    });

    it("otro adulto, el superadministrador, otra cuenta y anon no leen, suben ni borran", async () => {
      for (const client of [member, actors.superadmin, actors.b, anonClient()]) {
        expect((await client.storage.from("wardrobe").createSignedUrl(ownPath, 60)).error).not.toBeNull();
        expect((await client.storage.from("wardrobe").download(leoPath)).error).not.toBeNull();
        expect((await upload(client, leoPath)).error).not.toBeNull();
        const listed = await client.storage.from("wardrobe").list(a.subjectId);
        expect(listed.data ?? []).toEqual([]);
        await client.storage.from("wardrobe").remove([ownPath]);
      }
      expect((await actors.a.storage.from("wardrobe").download(ownPath)).error).toBeNull();
    });

    it("solo service_role lista fotos huérfanas", async () => {
      const denied = await actors.a.rpc("wardrobe_orphan_photos", { p_limit: 10 });
      expect(denied.error).not.toBeNull();
      expect(await orphanPhotos()).not.toContain(ownPath);
    });

    it("borrar la prenda permite borrar su foto; si quedó, aparece como huérfana", async () => {
      const extra = (await addItem(actors.a, a.subjectId, "Temporal")).data!.id as string;
      const path = `${a.subjectId}/${extra}.jpg`;
      expect((await upload(actors.a, path)).error).toBeNull();
      expect((await actors.a.from("wardrobe_items").delete().eq("id", extra)).error).toBeNull();
      expect(await orphanPhotos()).toContain(path);
      const removed = await actors.a.storage.from("wardrobe").remove([path]);
      expect(removed.data).toHaveLength(1);
      expect(await orphanPhotos()).not.toContain(path);
    });

    it("quitar al dependiente borra sus prendas (cascada) y sus fotos quedan listas para la limpieza", async () => {
      await saveMembers(actors.a, a.householdId, [{ id: a.subjectId, self: true, name: "Ana" }]);
      const admin = adminClient();
      expect((await admin.from("wardrobe_items").select("id").eq("subject_id", leo)).data).toEqual([]);
      const orphans = await orphanPhotos();
      expect(orphans).toContain(leoPath);
      expect(orphans).not.toContain(ownPath);
      const removed = await admin.storage.from("wardrobe").remove(orphans);
      expect(removed.error).toBeNull();
      expect(await orphanPhotos()).toEqual([]);
      expect((await actors.a.storage.from("wardrobe").download(ownPath)).error).toBeNull();
    });
  });
});
