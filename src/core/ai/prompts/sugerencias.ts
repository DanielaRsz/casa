import type { Meal } from "@/modules/menu/schemas";

/**
 * Entrada del prompt de sugerencias. Por privacidad (Fase 0) NO lleva integrantes, metas
 * personales, padecimientos, alergias ni restricciones: el balance usa una meta de referencia
 * de adulto promedio y el servidor filtra las respuestas contra las restricciones privadas.
 */
export type SuggestPromptInput = {
  meal: Meal | null;
  /** Calorías, proteína y fibra de referencia por porción (UNA persona, adulto promedio). */
  perServing: { kcal: number; protein_g: number; fiber_g: number };
  /** Gustos del hogar que pueden compartirse (ya filtrados por `aiSafeTastes`). */
  dislikes: string[];
  pantry: string[];
  avoidNames: string[];
};

/** Prompt para proponer 3 recetas nuevas, nutritivas y balanceadas para el hogar. */
export function suggestRecipesPrompt(input: SuggestPromptInput): string {
  const meal = input.meal ? `de ${input.meal}` : "(una de desayuno, una de comida y una de cena)";
  return `Eres cocinero en México. Propón 3 recetas ${meal} caseras, económicas, nutritivas y
balanceadas para un hogar.

- No le gusta al hogar: ${input.dislikes.join(", ") || "(nada en especial)"}.
- Si puedes, aprovecha lo que hay en la alacena: ${input.pantry.slice(0, 40).join(", ") || "(vacía)"}.
- No repitas estas recetas que ya tiene: ${input.avoidNames.slice(0, 60).join(", ") || "(ninguna)"}.

BALANCE (por UNA porción para UNA persona): cerca de ${input.perServing.kcal} kcal, al menos
${input.perServing.protein_g} g de proteína y ${input.perServing.fiber_g} g de fibra; incluye verdura o
leguminosa, proteína y un carbohidrato de preferencia integral; grasa moderada.

Para cada receta:
- name y meal (desayuno, comida o cena).
- ingredients: cantidades para UNA persona; unit es pieza, g, kg, ml, l o paquete.
- steps: de 3 a 10 pasos claros, sin número al inicio; no sugieras ingredientes fuera de la lista.
- tips: de 2 a 4 recomendaciones cortas y generales (cómo servirla, guardarla o equilibrar la porción).
- nutrition: kcal, protein_g, carbs_g, fat_g y fiber_g de UNA porción (tablas de composición).
Responde solo con el JSON pedido.`;
}
