import { describe, expect, it } from "vitest";
import { explainError } from "@/core/errors/explain";
import { ERROR_CODES, ERROR_MESSAGES } from "@/core/result";

// Ventana de error: cada error explica qué pasó, por qué y qué hacer, sin trazas técnicas.
describe("explainError", () => {
  it("cada código de error tiene título, porqué y al menos un paso a seguir", () => {
    for (const code of ERROR_CODES) {
      const info = explainError({ code, message: ERROR_MESSAGES[code] });
      expect(info.title, code).not.toBe("");
      expect(info.why.length, code).toBeGreaterThan(20);
      expect(info.todo.length, code).toBeGreaterThan(0);
    }
  });

  it("reconoce un mensaje estándar suelto y conserva un mensaje propio", () => {
    expect(explainError(ERROR_MESSAGES.LIMITE_DIARIO).title).toBe("Llegaste al límite de hoy");
    const custom = explainError("No pudimos procesar la foto. Intenta con otra.");
    expect(custom.title).toBe("Algo salió mal");
    expect(custom.message).toBe("No pudimos procesar la foto. Intenta con otra.");
  });

  it("resume los errores de campos sin repetirlos", () => {
    const info = explainError({
      code: "VALIDACION",
      message: ERROR_MESSAGES.VALIDACION,
      fieldErrors: { email: ["Escribe un correo válido."], confirm: ["Las contraseñas no coinciden.", "Escribe un correo válido."] },
    });
    expect(info.details).toEqual(["Escribe un correo válido.", "Las contraseñas no coinciden."]);
    expect(info.tone).toBe("aviso");
  });
});
