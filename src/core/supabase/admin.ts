import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/core/env";
import { publicEnv } from "@/core/env-public";

/**
 * Cliente con la service role: IGNORA RLS. Usarlo únicamente desde `src/modules/admin/` (alta,
 * baja y bloqueo de cuentas), `src/modules/auth/` (marcar el cambio de contraseña) y
 * `src/modules/wardrobe/cleanup.ts` (borrar fotos huérfanas de ropa), y nunca para leer datos de
 * usuarios (contracts/app-interfaces.md).
 */
export function createSupabaseAdminClient() {
  const { supabaseUrl } = publicEnv();
  return createClient(supabaseUrl, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
