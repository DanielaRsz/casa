import { formatMXN } from "@/core/money";

/**
 * Entrada del prompt de reemplazo. Por privacidad (Fase 0) NO lleva padecimientos, alergias ni
 * restricciones: el servidor valida la propuesta contra ellos y, si falla, pide otra sin decir
 * por qué.
 */
export type ReplaceDishPromptInput = {
  /** `null` si el nombre delata una restricción privada: entonces no se nombra. */
  currentName: string | null;
  meal: string;
  householdSize: number;
  otherDishes: string[];
  pantry: string[];
  /** Gustos del hogar que pueden compartirse (ya filtrados por `aiSafeTastes`). */
  dislikes: string[];
  /** Lo que queda del presupuesto para comprar los ingredientes nuevos de este platillo. */
  availableCents: number;
  feedback?: string;
};

/** Prompt para reemplazar un platillo del menú (FR-020). */
export function replaceDishPrompt(input: ReplaceDishPromptInput): string {
  const current = input.currentName === null ? "al platillo actual" : `a «${input.currentName}»`;
  const distinct = input.currentName === null ? "Debe ser un platillo nuevo" : `Debe ser distinto de «${input.currentName}»`;
  return `Propón UN platillo de ${input.meal} para un hogar en México de ${input.householdSize}
persona(s) que reemplace ${current}. ${distinct} y
de preferencia distinto de estos platillos del menú: ${input.otherDishes.slice(0, 40).join(", ")}.

- Cocina mexicana casera y económica. Cantidades para todo el hogar.
- Lo que compres nuevo no debe costar más de ${formatMXN(Math.max(input.availableCents, 0))}.
- Si puedes, aprovecha la alacena: ${input.pantry.join(", ") || "(vacía)"}.
- No le gusta al hogar: ${input.dislikes.join(", ") || "(nada en especial)"}.

Para cada ingrediente: name en español; normalized_name en minúsculas, sin acentos y en singular
(para productos de la alacena usa exactamente su nombre normalizado); quantity y unit (pieza, g,
kg, ml, l o paquete); from_pantry; est_unit_price_cents en centavos MXN por 1 unidad base (kg, l,
pieza o paquete); dalo siempre, también para productos de la alacena.

En nutrition da los valores de UNA porción para UNA persona: kcal, protein_g, carbs_g, fat_g y
fiber_g (gramos).
${input.feedback ? `\nCorrige esto de tu propuesta anterior: ${input.feedback}\n` : ""}
Responde solo con el JSON pedido.`;
}

/** Prompt para estimar el precio de referencia de un ingrediente en México. */
export function estimatePricePrompt(name: string, baseUnit: string): string {
  return `¿Cuál es el precio típico en un supermercado de México de «${name}», en centavos de peso
mexicano por 1 ${baseUnit}? Da un solo número entero realista (p. ej. 1 kg de arroz ≈ 3000).
Responde solo con el JSON pedido.`;
}

/** Prompt para estimar la nutrición por porción de un platillo tras cambiarle un ingrediente. */
export function nutritionPrompt(dishName: string, householdSize: number, ingredients: string[]): string {
  return `Estima la nutrición de UNA porción para UNA persona del platillo «${dishName}», que se
prepara para ${householdSize} persona(s) con estos ingredientes (cantidades para todo el hogar):
${ingredients.map((item) => `- ${item}`).join("\n")}

Usa tablas de composición de alimentos. Da kcal, protein_g, carbs_g, fat_g y fiber_g (gramos).
Responde solo con el JSON pedido.`;
}
