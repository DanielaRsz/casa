import "server-only";
import { z } from "zod";

/**
 * Variables SOLO de servidor (constitución III): nunca con el prefijo NEXT_PUBLIC_ y solo
 * importables desde módulos `server-only`. Se validan al primer uso para que la app pueda
 * arrancar y mostrar un error claro si falta alguna.
 */
const ServerEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string({ error: "Falta SUPABASE_SERVICE_ROLE_KEY." })
    .min(20, { error: "SUPABASE_SERVICE_ROLE_KEY no parece válida." }),
  GEMINI_API_KEY: z
    .string({ error: "Falta GEMINI_API_KEY." })
    .min(10, { error: "GEMINI_API_KEY no parece válida." }),
  GEMINI_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) {
    return cached;
  }
  const parsed = ServerEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL || undefined,
  });
  if (!parsed.success) {
    throw new Error(
      `Configuración incompleta del servidor: ${parsed.error.issues.map((i) => i.message).join(" ")} ` +
        "Revisa .env.local (ver .env.example).",
    );
  }
  cached = parsed.data;
  return cached;
}
