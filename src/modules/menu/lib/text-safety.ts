import { lactoseFreeDairyTerms, matchedTermsWithLinks, mentionsWords, violatesRestrictions } from "./restrictions";

/**
 * Validación de texto libre de la IA (pasos, recomendaciones, nombres de platillos) contra las
 * restricciones privadas del hogar. Se ejecuta SOLO en el servidor y su resultado nunca se envía a
 * la IA: si algo no pasa, se pide otra versión con un mensaje genérico o se descarta.
 *
 * Usa el mismo comparador que los ingredientes (`matchedTerms`): palabras completas, sin signos ni
 * acentos, y sin contar los contextos culinarios inocentes («formar una pasta», «leche de coco»).
 */

/**
 * Términos prohibidos que aparecen en `text`.
 *
 * `allowedIngredients` son los ingredientes del platillo que el usuario eligió. Un ingrediente que
 * choca con una restricción médica (`medical`: alergias, restricciones y padecimientos) NUNCA
 * vuelve permitido un término. Los que pasan solo relajan dos cosas:
 * - un rechazo por gusto («no le gusta la cebolla») que el propio platillo lleva;
 * - un lácteo declarado sin lactosa («Leche deslactosada»): el texto puede llamarlo «la leche» solo
 *   si la mención no especifica otra variante y ningún otro ingrediente se llama igual. «Leche
 *   entera», «leche de vaca» u otros lácteos se siguen bloqueando (`matchedTermsWithLinks`).
 * `medical` por omisión es todo `blocked` (lo más conservador).
 */
export function blockedTermsInText(
  text: string,
  blocked: readonly string[],
  allowedIngredients: readonly string[] = [],
  medical: readonly string[] = blocked,
): string[] {
  const medicalSet = new Set(medical);
  const safeIngredients = allowedIngredients.filter((name) => !violatesRestrictions(name, medical));
  const tasteOnly = (term: string) => !medicalSet.has(term) && safeIngredients.some((name) => violatesRestrictions(name, [term]));
  return matchedTermsWithLinks(text, blocked.filter((term) => !tasteOnly(term)), linkedLactoseFree(safeIngredients, allowedIngredients));
}

/**
 * Lácteos a los que el texto puede referirse sin especificar variante («la leche»): los que un
 * ingrediente validado declara sin lactosa y que ningún OTRO ingrediente del platillo menciona.
 * Con «Leche deslactosada» y «Leche de coco», «la leche» es ambigua: no se vincula (conservador).
 */
function linkedLactoseFree(safeIngredients: readonly string[], allIngredients: readonly string[]): Set<string> {
  const candidates = new Set(safeIngredients.flatMap(lactoseFreeDairyTerms));
  return new Set([...candidates].filter((term) => allIngredients.filter((name) => mentionsWords(name, term)).length === 1));
}

/** ¿El texto está libre de términos prohibidos? */
export function isTextSafe(
  text: string,
  blocked: readonly string[],
  allowedIngredients: readonly string[] = [],
  medical: readonly string[] = blocked,
): boolean {
  return blockedTermsInText(text, blocked, allowedIngredients, medical).length === 0;
}
