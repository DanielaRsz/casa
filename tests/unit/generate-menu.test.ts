import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MenuContext } from "@/modules/menu/lib/evaluate-menu";
import { generateMenu, MENU_DEADLINE_MS } from "@/modules/menu/lib/generate-menu";
import type { GeneratedMenu } from "@/modules/menu/schemas";
import { fail, ok, type ActionResult } from "@/core/result";
import { buildMenu, ingredient } from "./fixtures/menu";

// T170 — plazo de 80 s, reparaciones y precedencia de generateMenu.
const TODAY = "2026-12-08";
const context = (overrides: Partial<MenuContext["profile"]> = {}, pantry: MenuContext["pantry"] = []): MenuContext => ({
  profile: { restrictions: ["sin mariscos"], dislikedIngredients: [], favoriteDishes: [], budgetCents: 150_000, householdSize: 2, ...overrides },
  pantry,
  prices: new Map(),
});

type CallArgs = { signal?: AbortSignal; prompt: string };
type Step = (args: CallArgs) => Promise<ActionResult<GeneratedMenu>>;

/** `callStructured` simulado: cada llamada ejecuta el siguiente paso. */
function fakeCall(...steps: Step[]) {
  const call = vi.fn(async (args: CallArgs) => {
    const step = steps[Math.min(call.mock.calls.length - 1, steps.length - 1)];
    return step ? step(args) : fail<GeneratedMenu>("ERROR_INESPERADO");
  });
  return call;
}
const respond = (menu: GeneratedMenu, delayMs = 1_000): Step => () =>
  new Promise((resolve) => setTimeout(() => resolve(ok(menu)), delayMs));
/** Nunca termina por sí sola: solo responde cuando se aborta. */
const hang: Step = ({ signal }) =>
  new Promise((resolve) => signal?.addEventListener("abort", () => resolve(fail("IA_NO_DISPONIBLE"))));

const withShrimp = buildMenu((dish, day, meal) =>
  day === 0 && meal === "cena" ? { ...dish, ingredients: [ingredient({ name: "Camarón", normalized_name: "camaron" })] } : dish,
);
const expensive = buildMenu((dish) => ({ ...dish, ingredients: [ingredient({ quantity: 1, unit: "kg", est_unit_price_cents: 20_000 })] }));

async function run(call: ReturnType<typeof fakeCall>, ctx = context()) {
  const promise = generateMenu({ context: ctx, startDate: TODAY, today: TODAY, call });
  await vi.runAllTimersAsync();
  return promise;
}

describe("generateMenu", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("un menú válido se acepta a la primera, con lista de compras y costos", async () => {
    const call = fakeCall(respond(buildMenu()));
    const result = await run(call);
    expect(call).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.payload.dishes).toHaveLength(45);
      expect(result.data.payload.shopping[0]).toMatchObject({ normalized_name: "arroz", quantity: 9, unit: "kg" });
      expect(result.data.unusedPantry).toEqual([]);
    }
  });

  it("si la primera llamada no termina al vencer el plazo → IA_NO_DISPONIBLE antes de 80 s", async () => {
    const start = Date.now();
    const result = await run(fakeCall(hang));
    expect(result).toMatchObject({ ok: false, error: { code: "IA_NO_DISPONIBLE" } });
    expect(Date.now() - start).toBeLessThanOrEqual(MENU_DEADLINE_MS);
  });

  it("no lanza reparaciones si quedan menos de 20 s", async () => {
    const call = fakeCall(respond(withShrimp, 65_000), respond(buildMenu()));
    const result = await run(call);
    expect(call).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, error: { code: "IA_RESTRICCION" } });
  });

  it("repara y acepta el menú corregido", async () => {
    const call = fakeCall(respond(withShrimp), respond(buildMenu()));
    const result = await run(call);
    expect(call).toHaveBeenCalledTimes(2);
    // Privacidad: la reparación pide cambiar el platillo, pero NO nombra el ingrediente que choca
    // con una restricción privada («sin mariscos») ni la restricción.
    const repair = call.mock.calls[1]?.[0].prompt ?? "";
    expect(repair).toMatch(/«Platillo 0 cena» no se puede servir en este hogar/);
    expect(repair).not.toMatch(/camar[oó]n|marisco/i);
    expect(result.ok).toBe(true);
  });

  it("nunca hace más de 2 reparaciones; si persiste RN3 → IA_RESTRICCION", async () => {
    const call = fakeCall(respond(withShrimp));
    const result = await run(call);
    expect(call).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({ ok: false, error: { code: "IA_RESTRICCION" } });
  });

  it("si persiste RN2 → PRESUPUESTO_INSUFICIENTE con faltanteCents", async () => {
    const result = await run(fakeCall(respond(expensive)));
    expect(result).toMatchObject({ ok: false, error: { code: "PRESUPUESTO_INSUFICIENTE", faltanteCents: 900_000 - 150_000 } });
  });

  it("si solo persiste RN1 → se acepta con unusedPantry", async () => {
    const ctx = context({}, [{ name: "Lentejas", normalized_name: "lenteja", quantity: 1, unit: "kg", expires_on: null }]);
    const result = await run(fakeCall(respond(buildMenu())), ctx);
    expect(result.ok && result.data.unusedPantry).toEqual(["Lentejas"]);
  });
});
