import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// LIFE OS, Fase 1 (estructura): código compartido e infraestructura en src/core, funcionalidades
// del producto en src/modules.

function filesUnder(path: string): string[] {
  return statSync(path).isDirectory() ? readdirSync(path).flatMap((entry) => filesUnder(join(path, entry))) : [path];
}

const sources = (root: string) => filesUnder(root).filter((file) => /\.(ts|tsx|mts)$/.test(file));
const slash = (file: string) => file.replaceAll("\\", "/");

/**
 * Dependencias de core hacia modules que ya existían antes de la reorganización. Resolverlas exige
 * cambiar código (no solo moverlo), así que quedan registradas aquí: la lista no debe crecer.
 */
const KNOWN_CORE_TO_MODULES = [
  "src/core/ai/privacy.ts → @/modules/health/conditions",
  "src/core/ai/privacy.ts → @/modules/menu/lib/restrictions",
  "src/core/ai/prompts/sugerencias.ts → @/modules/menu/schemas",
  "src/core/ui/Header.tsx → @/modules/auth/actions",
  "src/core/ui/Header.tsx → @/modules/auth/guards",
];

describe("estructura core/ y modules/", () => {
  it("las carpetas anteriores ya no existen", () => {
    for (const old of ["lib", "features", "components"]) {
      expect(existsSync(join("src", old)), `src/${old}`).toBe(false);
    }
    expect(existsSync(join("src", "core"))).toBe(true);
    expect(existsSync(join("src", "modules"))).toBe(true);
  });

  it("ningún archivo importa las rutas anteriores", () => {
    const offenders = [...sources("src"), ...sources("tests")].filter((file) =>
      /["']@\/(lib|features|components)\//.test(readFileSync(file, "utf8")),
    );
    expect(offenders.map(slash)).toEqual([]);
  });

  it("core no suma dependencias nuevas hacia modules", () => {
    const found = sources(join("src", "core")).flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(/from\s+["'](@\/modules\/[^"']+)["']/g)].map((match) => `${slash(file)} → ${match[1]}`),
    );
    expect(found.sort()).toEqual([...KNOWN_CORE_TO_MODULES].sort());
  });
});
