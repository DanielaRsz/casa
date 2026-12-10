import { ApiError } from "@google/genai";
import type { ErrorCode } from "@/core/result";

export type AiErrorInfo = { code: Extract<ErrorCode, "CUOTA_AGOTADA" | "IA_NO_DISPONIBLE">; retryable: boolean };

const TRANSIENT_STATUSES = new Set([500, 503, 504]);

/**
 * Traduce cualquier error de una llamada a Gemini a un código propio (research R4).
 * Nunca expone el mensaje técnico: la UI muestra el texto de ERROR_MESSAGES.
 */
export function mapAiError(error: unknown): AiErrorInfo {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return { code: "CUOTA_AGOTADA", retryable: false };
    }
    return { code: "IA_NO_DISPONIBLE", retryable: TRANSIENT_STATUSES.has(error.status) };
  }
  if (error instanceof Error && error.name === "AbortError") {
    // El plazo de la operación venció (SC-007): no hay tiempo para reintentar.
    return { code: "IA_NO_DISPONIBLE", retryable: false };
  }
  if (error instanceof TypeError) {
    // `fetch failed` y similares: fallo de red transitorio.
    return { code: "IA_NO_DISPONIBLE", retryable: true };
  }
  return { code: "IA_NO_DISPONIBLE", retryable: false };
}
