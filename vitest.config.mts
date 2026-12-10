import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Ejecutar con `npm test` / `npm run test:rls`: pasan por scripts/vitest.mjs, que evita un fallo
// de Vitest en Windows cuando la ruta empieza con `c:\` en minúscula.
const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts"],
          // `server-only` lanza fuera de los React Server Components; en pruebas es un no-op.
          alias: { "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)) },
        },
      },
      {
        resolve: { alias },
        test: {
          name: "rls",
          environment: "node",
          include: ["tests/rls/**/*.test.ts"],
          testTimeout: 30_000,
          hookTimeout: 30_000,
          fileParallelism: false,
          setupFiles: ["tests/rls/setup-env.ts"],
        },
      },
    ],
  },
});
