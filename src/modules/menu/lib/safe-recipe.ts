import { recipePrompt, type RecipePromptInput } from "@/core/ai/prompts/receta";
import { fail, ok, type ActionResult } from "@/core/result";
import { violatesRestrictions } from "./restrictions";
import { isTextSafe } from "./text-safety";

/**
 * Mensaje cuando un platillo no puede prepararse para el hogar. Es neutral a propósito: no dice
 * qué ingrediente choca ni con qué alergia, restricción o padecimiento (podría ser de otra persona).
 */
export const DISH_NOT_AVAILABLE_MESSAGE = "No podemos preparar la receta de este platillo para tu hogar. Elige otro platillo.";

/**
 * Validación previa (servidor) de un platillo antes de pedir su receta: el nombre y CADA
 * ingrediente se comparan con las restricciones médicas privadas del hogar (`medical`: alergias,
 * restricciones y padecimientos de todas las personas para quienes se cocina). No basta con que
 * el usuario haya aceptado el platillo: si algo choca, no se consume cuota, no se llama a la IA y
 * no se guarda nada. El nombre puede decir «leche» sin variante solo si se vincula sin ambigüedad
 * con un ingrediente validado como «Leche deslactosada» (ver `blockedTermsInText`).
 */
export function checkRecipeRequest(input: RecipePromptInput, medical: readonly string[]): ActionResult<null> {
  const names = input.ingredients.map((item) => item.name);
  const unsafe =
    names.some((name) => violatesRestrictions(name, medical)) || !isTextSafe(input.dishName, medical, names);
  return unsafe ? fail("IA_RESTRICCION", { message: DISH_NOT_AVAILABLE_MESSAGE }) : ok(null);
}

/** Quita la numeración o viñeta que a veces pone la IA al inicio de cada línea. */
export const cleanLines = (items: readonly string[]) =>
  items.map((item) => item.replace(/^\s*(\d+[.)-]|[-•*])\s*/, "").trim()).filter(Boolean);

/**
 * Retroalimentación para pedir otra receta. Es genérica a propósito: NO menciona qué ingrediente
 * falló ni por qué (eso revelaría una restricción médica o una alergia).
 */
export const RECIPE_RETRY_FEEDBACK =
  "Tu respuesta anterior no se puede usar. Escribe la receta de nuevo usando SOLO los ingredientes de la lista " +
  "(además de sal, agua, pimienta o aceite), sin sugerir ingredientes extra, acompañamientos ni sustituciones.";

export const RECIPE_ATTEMPTS = 2;

/**
 * Validación de una receta completa que se va a GUARDAR sin pasar por la IA (p. ej. una sugerencia
 * que el cliente reenvía): nombre, ingredientes y pasos deben pasar `medical`; las recomendaciones
 * que no pasan se quitan. Si algo choca, mensaje neutral y no se guarda.
 */
export function screenRecipeToSave(
  recipe: { name: string; ingredients: RecipePromptInput["ingredients"]; steps: readonly string[]; tips: readonly string[] },
  medical: readonly string[],
): ActionResult<{ steps: string[]; tips: string[] }> {
  const request = checkRecipeRequest({ dishName: recipe.name, householdSize: 1, ingredients: recipe.ingredients }, medical);
  if (!request.ok) {
    return request;
  }
  const names = recipe.ingredients.map((item) => item.name);
  const safe = (text: string) => isTextSafe(text, medical, names);
  const steps = cleanLines(recipe.steps);
  if (!steps.every(safe)) {
    return fail("IA_RESTRICCION", { message: DISH_NOT_AVAILABLE_MESSAGE });
  }
  return ok({ steps, tips: cleanLines(recipe.tips).filter(safe) });
}

type Generate = (prompt: string) => Promise<ActionResult<{ steps: string[]; tips?: string[] }>>;

/**
 * Pide los pasos y recomendaciones de una receta y los valida contra las restricciones privadas
 * (`blocked`), que nunca se envían a la IA:
 * - pasos con un término prohibido → se pide otra versión (hasta 2 intentos) y, si persiste,
 *   `IA_RESTRICCION`. Nada inseguro se guarda ni se muestra;
 * - recomendaciones con un término prohibido → se descartan una por una.
 * Si `keepSteps` trae pasos ya guardados, se conservan y solo se validan las recomendaciones.
 *
 * Antes de todo se valida el platillo (`checkRecipeRequest`): si un ingrediente o el nombre choca
 * con `medical`, NO se llama a `generate`. `medical` por omisión es `blocked` (lo más conservador).
 */
export async function generateScreenedRecipe(
  generate: Generate,
  input: RecipePromptInput,
  blocked: readonly string[],
  keepSteps: readonly string[] | null = null,
  medical: readonly string[] = blocked,
): Promise<ActionResult<{ steps: string[]; tips: string[] | undefined }>> {
  const request = checkRecipeRequest(input, medical);
  if (!request.ok) {
    return request;
  }
  const allowed = input.ingredients.map((item) => item.name);
  const safe = (text: string) => isTextSafe(text, blocked, allowed, medical);
  const prompt = recipePrompt(input);

  for (let attempt = 0; attempt < RECIPE_ATTEMPTS; attempt += 1) {
    const generated = await generate(attempt === 0 ? prompt : `${prompt}\n\n${RECIPE_RETRY_FEEDBACK}`);
    if (!generated.ok) {
      return generated;
    }
    const steps = keepSteps ? [...keepSteps] : cleanLines(generated.data.steps);
    if (!keepSteps && !steps.every(safe)) {
      continue;
    }
    const tips = generated.data.tips ? cleanLines(generated.data.tips).filter(safe) : undefined;
    return ok({ steps, tips });
  }
  return fail("IA_RESTRICCION", { message: "No logramos una receta que respete tus restricciones. Intenta de nuevo." });
}
