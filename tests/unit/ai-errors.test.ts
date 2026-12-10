import { describe, expect, it } from "vitest";
import { ApiError } from "@google/genai";
import { mapAiError } from "@/core/ai/errors";

// T039 — traducción de errores de Gemini a códigos propios, sin mensajes técnicos.
const apiError = (status: number) => new ApiError({ message: `fallo ${status}`, status });

describe("mapAiError", () => {
  it("429 de Google → CUOTA_AGOTADA, sin reintento", () => {
    expect(mapAiError(apiError(429))).toEqual({ code: "CUOTA_AGOTADA", retryable: false });
  });

  it.each([500, 503, 504])("%i → IA_NO_DISPONIBLE reintentable", (status) => {
    expect(mapAiError(apiError(status))).toEqual({ code: "IA_NO_DISPONIBLE", retryable: true });
  });

  it.each([400, 403, 404])("otros estados (%i) → IA_NO_DISPONIBLE sin reintento", (status) => {
    expect(mapAiError(apiError(status))).toEqual({ code: "IA_NO_DISPONIBLE", retryable: false });
  });

  it("un error de red → IA_NO_DISPONIBLE reintentable", () => {
    expect(mapAiError(new TypeError("fetch failed"))).toEqual({
      code: "IA_NO_DISPONIBLE",
      retryable: true,
    });
  });

  it("una llamada abortada por el plazo → IA_NO_DISPONIBLE sin reintento", () => {
    const abort = new DOMException("The operation was aborted.", "AbortError");
    expect(mapAiError(abort)).toEqual({ code: "IA_NO_DISPONIBLE", retryable: false });
  });

  it("cualquier otra cosa → IA_NO_DISPONIBLE sin reintento", () => {
    expect(mapAiError("raro")).toEqual({ code: "IA_NO_DISPONIBLE", retryable: false });
  });
});
