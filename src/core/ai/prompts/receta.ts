import type { Unit } from "@/core/units";

/**
 * Entrada del prompt de receta. Por privacidad (Fase 0) NO lleva integrantes, padecimientos,
 * alergias ni restricciones: el servidor valida la respuesta contra ellos sin revelarlos.
 */
export type RecipePromptInput = {
  dishName: string;
  householdSize: number;
  ingredients: { name: string; quantity: number; unit: Unit }[];
};

/** Prompt de los pasos y las recomendaciones de la receta (FR-017). */
export function recipePrompt({ dishName, householdSize, ingredients }: RecipePromptInput): string {
  const list = ingredients.map((item) => `- ${item.name}: ${item.quantity} ${item.unit}`).join("\n");
  return `Escribe la receta de «${dishName}» para ${householdSize} persona(s), en español de México.

Ingredientes (úsalos exactamente; no agregues otros salvo sal, agua, pimienta o aceite):
${list || "- (es un sobrante: explica cómo recalentarlo y servirlo)"}

steps: entre 3 y 12 pasos (sin el número al inicio), claros, breves y en orden, con tiempos y
temperaturas cuando ayuden. No sugieras ingredientes extra, acompañamientos ni sustituciones.

tips: entre 3 y 6 recomendaciones cortas (máximo 220 caracteres cada una), generales para
cualquier persona:
- trucos de cocina para que quede mejor o más rápido;
- cómo guardar o aprovechar lo que sobre;
- cómo servir una porción equilibrada (más verdura, porciones moderadas).
Responde solo con el JSON pedido.`;
}
