import { z } from "zod";

/**
 * Palabras clave que Gemini no necesita y que hacen «demasiado complejo» el esquema para su
 * decodificación restringida (límites de longitud, de arreglos y numéricos anidados). La
 * respuesta se sigue validando con el esquema Zod COMPLETO, así que no se pierde ninguna regla.
 */
const HEAVY_KEYWORDS = new Set([
  "$schema",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "pattern",
]);

function strip(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(strip);
  }
  if (node === null || typeof node !== "object") {
    return node;
  }
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !HEAVY_KEYWORDS.has(key))
      .map(([key, value]) => [key, strip(value)]),
  );
}

/** JSON Schema ligero para `responseJsonSchema` a partir de un esquema Zod. */
export function toGeminiJsonSchema(schema: z.ZodType): unknown {
  return strip(z.toJSONSchema(schema));
}
