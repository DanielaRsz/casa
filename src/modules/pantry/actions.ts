"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth/guards";
import { dataScope } from "@/modules/household/scope";
import { mergeDetections } from "@/modules/capture/lib/merge-detections";
import { ConfirmCaptureSchema } from "@/modules/capture/schemas";
import { normalizeName } from "@/core/normalize";
import { fail, fromZodError, ok, type ActionResult } from "@/core/result";
import { convertQty, toBaseUnit, UNITS, type Unit } from "@/core/units";
import { DeletePantryItemSchema, PantryItemSchema } from "./schemas";

function revalidatePantry() {
  revalidatePath("/alacena");
  revalidatePath("/");
  revalidatePath("/compras");
}

/**
 * Guarda en la alacena lo revisado de una captura (FR-008). Si es ticket, además recuerda el
 * precio por unidad base de cada línea con precio (FR-013). Las fotos nunca llegan aquí (A6).
 */
export async function confirmCapture(input: unknown): Promise<ActionResult<{ added: number; updated: number }>> {
  const { supabase, user } = await requireUser();
  const parsed = ConfirmCaptureSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { kind } = parsed.data;
  const scope = await dataScope(supabase, user.id);
  const items = mergeDetections(parsed.data.items);

  // Lo marcado como «actualizar» (escaneo del refri) reemplaza la cantidad del producto que ya
  // está en la alacena, convertida a su unidad. Si no existe o la unidad no es compatible, se agrega.
  const toReplace = new Set(
    parsed.data.items.filter((item) => item.replace).map((item) => normalizeName(item.name)),
  );
  const toAdd: typeof items = [];
  let updated = 0;
  if (toReplace.size > 0) {
    const { data: existing, error: readError } = await supabase
      .from("pantry_items")
      .select("id, normalized_name, unit, expires_on")
      .eq(scope.column, scope.value)
      .in("normalized_name", [...toReplace]);
    if (readError) {
      return fail("ERROR_INESPERADO");
    }
    for (const item of items) {
      const row = toReplace.has(item.normalized_name)
        ? existing.find((current) =>
            current.normalized_name === item.normalized_name &&
            (UNITS as readonly string[]).includes(current.unit) &&
            convertQty(item.quantity, item.unit, current.unit as Unit) !== null)
        : undefined;
      if (!row) {
        toAdd.push(item);
        continue;
      }
      const quantity = Math.round((convertQty(item.quantity, item.unit, row.unit as Unit) ?? item.quantity) * 100) / 100;
      const { error: updateError } = await supabase
        .from("pantry_items")
        .update({ quantity, expires_on: item.expires_on ?? row.expires_on, source: "foto" })
        .eq("id", row.id)
        .eq(scope.column, scope.value);
      if (updateError) {
        return fail("ERROR_INESPERADO");
      }
      updated += 1;
    }
  } else {
    toAdd.push(...items);
  }

  const { error } = toAdd.length === 0 ? { error: null } : await supabase.rpc("add_pantry_items", {
    p_items: toAdd.map(({ name, normalized_name, quantity, unit, expires_on }) => ({
      name, normalized_name, quantity, unit, expires_on: expires_on ?? "",
    })),
    p_source: kind === "ticket" ? "ticket" : "foto",
  });
  if (error) {
    return fail("ERROR_INESPERADO");
  }

  if (kind === "ticket") {
    const prices = new Map<string, { normalized_name: string; base_unit: string; price_cents: number; source: "ticket" }>();
    for (const item of items) {
      if (item.unit_price_cents !== null) {
        const base_unit = toBaseUnit(1, item.unit).unit;
        prices.set(`${item.normalized_name}|${base_unit}`, {
          normalized_name: item.normalized_name, base_unit, price_cents: item.unit_price_cents, source: "ticket",
        });
      }
    }
    if (prices.size > 0) {
      await supabase.from("ingredient_prices").upsert([...prices.values()], { onConflict: "household_id,normalized_name,base_unit" });
    }
  }

  revalidatePantry();
  return ok({ added: toAdd.length, updated });
}

/** Alta o edición manual de un producto (FR-010). Un alta existente suma cantidades. */
export async function upsertPantryItem(input: unknown): Promise<ActionResult<null>> {
  const { supabase, user } = await requireUser();
  const parsed = PantryItemSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const { id, name, quantity, unit, expires_on } = parsed.data;
  const normalized_name = normalizeName(name);
  const scope = await dataScope(supabase, user.id);

  if (id) {
    const { error } = await supabase
      .from("pantry_items")
      .update({ name, normalized_name, quantity, unit, expires_on, source: "manual" })
      .eq("id", id)
      .eq(scope.column, scope.value);
    if (error) {
      return error.code === "23505"
        ? fail("VALIDACION", { fieldErrors: { name: ["Ya tienes ese producto con esa unidad; edítalo a él."] } })
        : fail("ERROR_INESPERADO");
    }
  } else {
    const { error } = await supabase.rpc("add_pantry_items", {
      p_items: [{ name, normalized_name, quantity, unit, expires_on: expires_on ?? "" }],
      p_source: "manual",
    });
    if (error) {
      return fail("ERROR_INESPERADO");
    }
  }
  revalidatePantry();
  return ok(null);
}

/** Quita un producto de la alacena. */
export async function deletePantryItem(input: unknown): Promise<ActionResult<null>> {
  const { supabase, user } = await requireUser();
  const parsed = DeletePantryItemSchema.safeParse(input);
  if (!parsed.success) {
    return fromZodError(parsed.error);
  }
  const scope = await dataScope(supabase, user.id);
  const { error } = await supabase.from("pantry_items").delete().eq("id", parsed.data.id).eq(scope.column, scope.value);
  if (error) {
    return fail("ERROR_INESPERADO");
  }
  revalidatePantry();
  return ok(null);
}
