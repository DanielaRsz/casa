import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Helpers de las pruebas RLS (constitución: «por cada tabla, una prueba que demuestre que RLS
 * impide a un usuario leer o modificar los datos de otro»).
 *
 * Requiere un Supabase de pruebas: local (`npx supabase start`, con Docker) o un proyecto
 * gratuito dedicado (research R13, plan B). Las llaves se leen de `.env.test.local`.
 */

export const TEST_PASSWORD = "Prueba123!";

type Role = "user" | "superadmin";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Falta ${name} en .env.test.local. Las pruebas RLS necesitan un Supabase de pruebas.`,
    );
  }
  return value;
}

const url = () => requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const publishableKey = () => requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const serviceRoleKey = () => requireEnv("SUPABASE_SERVICE_ROLE_KEY");

const noSession = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Cliente con la service role: ignora RLS. Solo para preparar y verificar datos. */
export function adminClient(): SupabaseClient {
  return createClient(url(), serviceRoleKey(), noSession);
}

/** Cliente sin sesión (rol `anon`). */
export function anonClient(): SupabaseClient {
  return createClient(url(), publishableKey(), noSession);
}

const createdUserIds: string[] = [];

/** Correo único por ejecución para que las pruebas no choquen entre sí. */
export function uniqueEmail(prefix: string): string {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${suffix}@rls.test`;
}

/** Crea un usuario confirmado, sin cambio obligatorio de contraseña, con el rol indicado. */
export async function createTestUser(email: string, role: Role = "user"): Promise<string> {
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) {
    throw new Error(`No se pudo crear ${email}: ${error?.message ?? "sin usuario"}`);
  }
  const id = data.user.id;
  createdUserIds.push(id);

  const { error: updateError } = await admin
    .from("accounts")
    .update({ role, must_change_password: false })
    .eq("id", id);
  if (updateError) {
    throw new Error(`No se pudo preparar la cuenta ${email}: ${updateError.message}`);
  }
  return id;
}

/** Devuelve un cliente autenticado como `email` (rol `authenticated`, sujeto a RLS). */
export async function signedInClient(email: string): Promise<SupabaseClient> {
  const client = createClient(url(), publishableKey(), noSession);
  const { error } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });
  if (error) {
    throw new Error(`No se pudo iniciar sesión como ${email}: ${error.message}`);
  }
  return client;
}

/**
 * Borra todos los usuarios creados en esta ejecución (la cascada borra sus datos). Antes quita sus
 * membresías de `member`: el último owner de un hogar con otras cuentas no se puede eliminar
 * (Fase 5), y así cada owner queda solo en su hogar.
 */
export async function cleanupUsers(): Promise<void> {
  const admin = adminClient();
  if (createdUserIds.length > 0) {
    await admin.from("household_users").delete().in("user_id", createdUserIds).eq("role", "member");
  }
  while (createdUserIds.length > 0) {
    const id = createdUserIds.pop();
    if (id) {
      await admin.auth.admin.deleteUser(id);
    }
  }
}

export type Actors = {
  a: SupabaseClient;
  b: SupabaseClient;
  superadmin: SupabaseClient;
  aId: string;
  bId: string;
  superadminId: string;
};

/** Crea el trío habitual: usuaria A, usuario B y un superadministrador, ya autenticados. */
export async function setupActors(prefix: string): Promise<Actors> {
  const aEmail = uniqueEmail(`${prefix}-a`);
  const bEmail = uniqueEmail(`${prefix}-b`);
  const sEmail = uniqueEmail(`${prefix}-admin`);
  const [aId, bId, superadminId] = await Promise.all([
    createTestUser(aEmail),
    createTestUser(bEmail),
    createTestUser(sEmail, "superadmin"),
  ]);
  const [a, b, superadmin] = await Promise.all([
    signedInClient(aEmail),
    signedInClient(bEmail),
    signedInClient(sEmail),
  ]);
  return { a, b, superadmin, aId, bId, superadminId };
}

const MEALS = ["desayuno", "comida", "cena"] as const;

/** Payload mínimo válido para la RPC `create_menu` (45 platillos y una línea de compras). */
export function buildMenuPayload(startDate = "2026-12-04") {
  const dishes = Array.from({ length: 15 }, (_, day) =>
    MEALS.map((meal) => ({
      day_index: day,
      meal,
      name: `Platillo ${day + 1} ${meal}`,
      ingredients: [
        { name: "Arroz", normalized_name: "arroz", quantity: 200, unit: "g", from_pantry: false },
      ],
      estimated_cost_cents: 1000,
      is_leftover: false,
    })),
  ).flat();

  return {
    start_date: startDate,
    budget_cents: 150000,
    household_size: 2,
    dishes,
    shopping: [
      {
        name: "Arroz",
        normalized_name: "arroz",
        quantity: 9,
        unit: "kg",
        price_cents: 30000,
        price_source: "estimado",
      },
    ],
  };
}
