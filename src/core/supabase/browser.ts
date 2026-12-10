import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/core/env-public";

/** Cliente de Supabase para componentes cliente. Usa solo la llave pública y respeta RLS. */
export function createSupabaseBrowserClient() {
  const { supabaseUrl, supabasePublishableKey } = publicEnv();
  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}
