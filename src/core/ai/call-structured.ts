import "server-only";
import type { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { serverEnv } from "@/core/env";
import { fail, ok, type ActionResult } from "@/core/result";
import { getGenAI } from "./client";
import { toGeminiJsonSchema } from "./gemini-schema";
import { mapAiError } from "./errors";
import { findPrivacyLeaks, type SensitiveContext } from "./privacy";

/** Con menos tiempo que esto antes del plazo no se inicia ningún reintento (SC-007). */
export const MIN_RETRY_WINDOW_MS = 20_000;
const TRANSIENT_RETRY_DELAY_MS = 2_000;

export type InlineImage = { mimeType: "image/jpeg"; base64: string };

/**
 * Únicas imágenes que pueden ir a la capa gratuita: fotos de alimentos (refri, alacena) y
 * recortes de tickets. Nunca fotos corporales ni de ropa (ADR-0001, A10).
 */
export type ImagePurpose = "alimentos" | "ticket";

export type CallStructuredOptions<T> = {
  schema: z.ZodType<T>;
  prompt: string;
  images?: InlineImage[];
  /** Obligatorio si hay imágenes: declara que son de alimentos o de un ticket. */
  imagePurpose?: ImagePurpose;
  /** Nombres y restricciones del hogar que el prompt NO puede contener (guardia de privacidad). */
  privacy?: SensitiveContext;
  /** Nivel de razonamiento. Los modelos Gemini 3.x rechazan `thinkingBudget: 0`; usar `MINIMAL`. */
  thinkingLevel?: ThinkingLevel;
  signal?: AbortSignal;
  /** Marca de tiempo (ms) a partir de la cual no se reintenta. */
  deadline?: number;
};

/**
 * Llama a Gemini pidiendo JSON con el esquema Zod como `responseJsonSchema`, y valida la
 * respuesta con el mismo esquema (constitución III; research R3).
 * - Respuesta inválida: 1 reintento con el error como retroalimentación.
 * - Error transitorio (500, 503, 504 o red): 1 reintento tras 2 s.
 * Ningún reintento se hace si queda poco tiempo antes de `deadline`.
 *
 * Privacidad (falla cerrado): antes de CADA envío se revisa el texto completo con
 * `findPrivacyLeaks`; si contiene nombres, salud, restricciones o datos corporales, la llamada no
 * sale y se devuelve `PRIVACIDAD_IA`. Las imágenes solo pasan si declaran `imagePurpose`.
 */
export async function callStructured<T>(options: CallStructuredOptions<T>): Promise<ActionResult<T>> {
  const { schema, prompt, images = [], imagePurpose, privacy, thinkingLevel, signal, deadline } = options;
  if (images.length > 0 && imagePurpose === undefined) {
    return fail("PRIVACIDAD_IA");
  }
  const responseJsonSchema = toGeminiJsonSchema(schema);
  const hasTimeToRetry = () => deadline === undefined || deadline - Date.now() >= MIN_RETRY_WINDOW_MS;

  let feedback: string | null = null;
  let retriedValidation = false;
  let retriedTransient = false;

  for (;;) {
    const outgoing = feedback ? `${prompt}\n\n${feedback}` : prompt;
    if (findPrivacyLeaks(outgoing, privacy).length > 0) {
      return fail("PRIVACIDAD_IA");
    }
    let text: string | undefined;
    try {
      const response = await getGenAI().models.generateContent({
        model: serverEnv().GEMINI_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              { text: outgoing },
              ...images.map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.base64 } })),
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseJsonSchema,
          ...(thinkingLevel === undefined ? {} : { thinkingConfig: { thinkingLevel } }),
          ...(signal ? { abortSignal: signal } : {}),
        },
      });
      text = response.text;
    } catch (error) {
      const { code, retryable } = mapAiError(error);
      if (retryable && !retriedTransient && hasTimeToRetry() && !signal?.aborted) {
        retriedTransient = true;
        await wait(TRANSIENT_RETRY_DELAY_MS);
        continue;
      }
      return fail(code);
    }

    const parsed = schema.safeParse(parseJson(text));
    if (parsed.success) {
      return ok(parsed.data);
    }
    if (!retriedValidation && hasTimeToRetry() && !signal?.aborted) {
      retriedValidation = true;
      feedback =
        "Tu respuesta anterior no cumplió el esquema JSON solicitado. Corrige estos problemas y " +
        `devuelve solo JSON válido: ${parsed.error.issues
          .slice(0, 10)
          .map((issue) => `${issue.path.join(".") || "(raíz)"}: ${issue.message}`)
          .join("; ")}`;
      continue;
    }
    return fail("IA_RESPUESTA_INVALIDA");
  }
}

function parseJson(text: string | undefined): unknown {
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
