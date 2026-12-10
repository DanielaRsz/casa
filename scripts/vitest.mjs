// Lanzador de Vitest para `npm test` y `npm run test:rls`.
//
// En Windows, si la terminal abre la carpeta como `c:\…` (letra de unidad en minúscula, como
// hace VS Code), Vitest carga dos copias de sí mismo y todas las pruebas fallan con «Cannot read
// properties of undefined (reading 'config')». Este lanzador ejecuta Vitest con la letra de
// unidad en mayúscula. En macOS y Linux no cambia nada.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const vitestPkg = require.resolve("vitest/package.json", { paths: [cwd] });
const vitestCli = path.join(path.dirname(vitestPkg), "vitest.mjs");

const child = spawn(process.execPath, [vitestCli, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
child.on("exit", (code, signal) => {
  process.exit(signal ? 1 : (code ?? 1));
});
