import { z } from "zod";

/**
 * Variables públicas (llegan al navegador). Se leen con su nombre literal para que Next.js las
 * incruste en el bundle del cliente. Las secretas viven en `env.ts` (solo servidor).
 */
const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ error: "NEXT_PUBLIC_SUPABASE_URL debe ser una URL válida." }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ error: "Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY." })
    .min(20, { error: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no parece válida." }),
});

export type PublicEnv = { supabaseUrl: string; supabasePublishableKey: string };

/** ¿Hay configuración pública de Supabase? Sirve para mostrar una guía en vez de un error. */
export function isSupabaseConfigured(): boolean {
  return PublicEnvSchema.safeParse(readPublicEnv()).success;
}

export function publicEnv(): PublicEnv {
  const parsed = PublicEnvSchema.safeParse(readPublicEnv());
  if (!parsed.success) {
    throw new Error(
      `Configuración incompleta de Supabase: ${parsed.error.issues.map((i) => i.message).join(" ")} ` +
        "Copia .env.example a .env.local y completa los valores.",
    );
  }
  return {
    supabaseUrl: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}

function readPublicEnv() {
  return {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
}
