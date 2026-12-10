import { formatMXN } from "@/core/money";
import type { Unit } from "@/core/units";

/**
 * Entrada del prompt del menú. Por privacidad (Fase 0) es una lista blanca: NO lleva integrantes,
 * nombres, padecimientos, alergias, restricciones, metas personales ni datos corporales. El
 * servidor valida cada platillo contra las restricciones privadas (RN3) sin revelarlas.
 */
export type MenuPromptInput = {
  startDate: string;
  today: string;
  householdSize: number;
  budgetCents: number;
  /** Gustos del hogar que pueden compartirse (ya filtrados por `aiSafeTastes`). */
  favoriteDishes: string[];
  dislikedIngredients: string[];
  /** Alacena utilizable (sin caducados ni productos bloqueados), ordenada por caducidad. */
  pantry: { name: string; normalized_name: string; quantity: number; unit: Unit; expires_on: string | null; soon: boolean }[];
  /** Precios recordados: nombre normalizado, unidad base y centavos. */
  prices: { normalized_name: string; base_unit: string; price_cents: number }[];
};

const list = (items: string[]) => (items.length > 0 ? items.join(", ") : "ninguno");

/** Prompt del menú de 15 días (RN1 a RN3, sobrantes y precios en centavos). */
export function menuPrompt(input: MenuPromptInput): string {
  const pantry =
    input.pantry.length > 0
      ? input.pantry
          .map(
            (item) =>
              `- ${item.name} (${item.normalized_name}): ${item.quantity} ${item.unit}` +
              (item.expires_on ? `, caduca ${item.expires_on}${item.soon ? " — POR CADUCAR, úsalo en los primeros días" : ""}` : ""),
          )
          .join("\n")
      : "(vacía: todo se compra)";
  const prices =
    input.prices.length > 0
      ? input.prices.map((price) => `- ${price.normalized_name}: ${price.price_cents} centavos por ${price.base_unit}`).join("\n")
      : "(sin precios recordados: estima precios de supermercado en México)";

  return `Eres un planificador de comidas para un hogar en México. Crea un menú de 15 días
(día 0 = ${input.startDate}; hoy es ${input.today}) con desayuno, comida y cena: exactamente 45
platillos, uno por cada combinación de day_index (0 a 14) y meal.

HOGAR
- Personas: ${input.householdSize}. Las cantidades de cada platillo son para todo el hogar.
- Presupuesto total de compras para los 15 días: ${formatMXN(input.budgetCents)} MXN (${input.budgetCents} centavos).
- Platillos favoritos: ${list(input.favoriteDishes)}.
- No le gusta: ${list(input.dislikedIngredients)}.

ALACENA (lo que ya hay en casa)
${pantry}

PRECIOS RECORDADOS (úsalos tal cual)
${prices}

REGLAS, en este orden de prioridad:
1. GUSTOS: ningún ingrediente puede ser algo que no le gusta al hogar, incluidos sus derivados.
2. PRESUPUESTO: la suma de lo que hay que comprar no debe superar el presupuesto. Prefiere
   cocina mexicana casera y económica: frijol, arroz, huevo, tortilla, verduras de temporada,
   pollo, lentejas.
3. ALACENA: usa cada producto de la alacena al menos una vez (los POR CADUCAR, antes de su fecha)
   antes de comprar cosas nuevas. No es necesario que todos los platillos usen la alacena.

FORMATO DE CADA INGREDIENTE
- name: nombre en español, como se compra (p. ej. «Pechuga de pollo»).
- normalized_name: el nombre en minúsculas, sin acentos y en singular (p. ej. «pechuga de pollo»).
  Para productos de la alacena usa EXACTAMENTE su normalized_name de la lista.
- quantity y unit: unit es una de pieza, g, kg, ml, l, paquete.
- from_pantry: true si sale de la alacena.
- est_unit_price_cents: precio estimado en centavos MXN por 1 unidad base (kg para g/kg, l para
  ml/l, pieza o paquete). Dalo SIEMPRE, también para productos de la alacena (por si hay que
  comprar más de lo que hay). Si hay precio recordado, usa ese.

NUTRICIÓN DE CADA PLATILLO (nutrition): valores de UNA porción para UNA persona, estimados con
tablas de composición de alimentos: kcal, protein_g, carbs_g, fat_g y fiber_g (gramos, puedes usar
un decimal). Procura un menú balanceado: verduras, leguminosas y fibra todos los días. Un sobrante
lleva la misma nutrición que su platillo original.

SOBRANTES: para ahorrar, puedes planear que una comida o cena se repita como sobrante en una
comida posterior. El platillo sobrante lleva is_leftover=true, ingredients=[] y leftover_from con
el day_index y meal del platillo original (que debe ser anterior); el original lleva la porción
doble en sus cantidades. Los platillos normales llevan is_leftover=false y leftover_from=null.

Varía los platillos: no repitas el mismo platillo (que no sea sobrante) más de 2 veces.
Responde solo con el JSON pedido.`;
}

export type RepairViolation =
  | { rule: "RN3"; dish: string; ingredient: string; byName?: true }
  | { rule: "RN2"; overBudgetCents: number }
  | { rule: "RN1"; item: string }
  | { rule: "caducidad"; item: string; expiresOn: string }
  | { rule: "sobrantes"; dish: string };

export type RepairOptions = {
  /**
   * Ingredientes que SÍ pueden nombrarse en la retroalimentación: los que solo chocan con lo que
   * no le gusta al hogar (ya se enviaron en el prompt). Un ingrediente bloqueado por una alergia,
   * restricción o padecimiento NUNCA se nombra: solo se pide cambiar el platillo.
   */
  canNameIngredient?: (ingredient: string) => boolean;
  /**
   * Cómo referirse a un platillo cuyo NOMBRE delata una restricción privada (p. ej. «Tostadas de
   * camarón» en un hogar sin mariscos): por su día y comida, nunca por su nombre.
   */
  describeSlot?: (dish: string) => string | undefined;
};

/** Retroalimentación concreta para reparar un menú (CL3), sin revelar restricciones privadas. */
export function buildRepairPrompt(violations: RepairViolation[], options: RepairOptions = {}): string {
  const { canNameIngredient = () => false, describeSlot = () => undefined } = options;
  const lines = new Set<string>();
  for (const violation of violations.slice(0, 25)) {
    switch (violation.rule) {
      case "RN3": {
        const dishSafe = canNameIngredient(violation.dish);
        const label = dishSafe ? `«${violation.dish}»` : (describeSlot(violation.dish) ?? "Uno de los platillos");
        lines.add(
          dishSafe && !violation.byName && canNameIngredient(violation.ingredient)
            ? `- ${label} usa «${violation.ingredient}», que no le gusta al hogar: sustitúyelo.`
            : `- ${label} no se puede servir en este hogar: cámbialo por un platillo completamente distinto, con otros ingredientes principales.`,
        );
        break;
      }
      case "RN2":
        lines.add(`- La lista de compras excede el presupuesto por ${formatMXN(violation.overBudgetCents)}: sustituye ingredientes caros por alternativas económicas como legumbres, huevo o verduras de temporada, y reduce porciones de carne.`);
        break;
      case "RN1":
        lines.add(`- No se usa «${violation.item}» de la alacena: inclúyelo en algún platillo con from_pantry=true.`);
        break;
      case "caducidad":
        lines.add(`- «${violation.item}» caduca el ${violation.expiresOn}: úsalo en un platillo antes de esa fecha.`);
        break;
      case "sobrantes":
        lines.add(`- «${violation.dish}» es sobrante: debe tener ingredients=[].`);
        break;
    }
  }
  return `El menú anterior tiene estos problemas. Devuelve el menú COMPLETO de 45 platillos corregido:\n${[...lines].join("\n")}`;
}
