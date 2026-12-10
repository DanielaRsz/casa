import { config } from "dotenv";

// Las pruebas RLS usan Supabase local (`npx supabase start`) o un proyecto de pruebas
// gratuito. Sus llaves viven en `.env.test.local`, que nunca se sube a git.
config({ path: ".env.test.local", quiet: true });
