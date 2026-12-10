import "server-only";
import { z } from "zod";
import type { SupabaseServerClient } from "@/core/supabase/server";
import { dataScope } from "@/modules/household/scope";
import { UNITS, type BaseUnit } from "@/core/units";
import { priceKey, type RememberedPrice } from "@/modules/shopping/lib/build-shopping-list";
import type { ValidationPantryItem } from "./validate-menu";

const PantryRowSchema = z.object({
  name: z.string(),
  normalized_name: z.string(),
  quantity: z.coerce.number(),
  unit: z.enum(UNITS),
  expires_on: z.string().nullable(),
});

const PriceRowSchema = z.object({
  normalized_name: z.string(),
  base_unit: z.enum(["kg", "l", "pieza", "paquete"]),
  price_cents: z.number(),
  source: z.enum(["estimado", "ticket", "manual"]),
});

/** Alacena del hogar en el formato que usan la lista de compras y la validación. */
export async function loadPantryStock(supabase: SupabaseServerClient, userId: string): Promise<ValidationPantryItem[]> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await supabase
    .from("pantry_items")
    .select("name, normalized_name, quantity, unit, expires_on")
    .eq(scope.column, scope.value);
  if (error) {
    throw new Error("No se pudo leer la alacena.");
  }
  return z.array(PantryRowSchema).parse(data);
}

/** Precios recordados por clave `nombre|unidad base`. */
export async function loadPrices(supabase: SupabaseServerClient, userId: string): Promise<Map<string, RememberedPrice>> {
  const scope = await dataScope(supabase, userId);
  const { data, error } = await supabase
    .from("ingredient_prices")
    .select("normalized_name, base_unit, price_cents, source")
    .eq(scope.column, scope.value);
  if (error) {
    throw new Error("No se pudieron leer los precios.");
  }
  return new Map(
    z.array(PriceRowSchema).parse(data).map((row) => [
      priceKey(row.normalized_name, row.base_unit as BaseUnit),
      { price_cents: row.price_cents, source: row.source },
    ]),
  );
}
