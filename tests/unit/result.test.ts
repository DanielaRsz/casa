import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ERROR_CODES, ERROR_MESSAGES, fail, fromZodError, ok } from "@/core/result";

// T026 — resultado común de Server Actions y Route Handlers.
describe("ERROR_MESSAGES", () => {
  it("define los 16 códigos de contracts/app-interfaces.md (Fase 0 agrega PRIVACIDAD_IA)", () => {
    expect(ERROR_CODES).toHaveLength(16);
  });

  it.each(ERROR_CODES)("%s tiene un mensaje en español, sin trazas técnicas", (code) => {
    const message = ERROR_MESSAGES[code];
    expect(message.length).toBeGreaterThan(10);
    expect(message).not.toMatch(/error:|exception|stack|undefined|null/i);
  });
});

describe("ok y fail", () => {
  it("ok envuelve los datos", () => {
    expect(ok({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
  });

  it("fail usa el mensaje del código por defecto", () => {
    expect(fail("PROHIBIDO")).toEqual({
      ok: false,
      error: { code: "PROHIBIDO", message: ERROR_MESSAGES.PROHIBIDO },
    });
  });

  it("fail acepta un mensaje y datos adicionales", () => {
    const result = fail("PRESUPUESTO_INSUFICIENTE", {
      message: "Faltan aprox. $200.00.",
      faltanteCents: 20000,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBe("Faltan aprox. $200.00.");
      expect(result.error.faltanteCents).toBe(20000);
    }
  });
});

describe("fromZodError", () => {
  it("produce VALIDACION con fieldErrors por campo", () => {
    const schema = z.object({
      email: z.email({ error: "Escribe un correo válido." }),
      edad: z.number().int(),
    });
    const parsed = schema.safeParse({ email: "no-es-correo", edad: 1 });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;

    const result = fromZodError(parsed.error);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDACION");
      expect(result.error.message).toBe(ERROR_MESSAGES.VALIDACION);
      expect(result.error.fieldErrors).toEqual({ email: ["Escribe un correo válido."] });
    }
  });
});
