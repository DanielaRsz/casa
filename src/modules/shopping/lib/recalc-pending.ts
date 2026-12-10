import {
  buildShoppingList,
  type PantryStock,
  type RememberedPrice,
  type ShoppingDish,
  type ShoppingLine,
} from "./build-shopping-list";

export type RecalcInput = {
  /** Todos los platillos del menú; los cocinados se ignoran. */
  dishes: ShoppingDish[];
  pantry: PantryStock[];
  prices: Map<string, RememberedPrice>;
  aiEstimates?: Map<string, number>;
  /** Líneas ya compradas: se conservan y suman al total. */
  purchased: { price_cents: number }[];
  today: string;
};

export type RecalcResult = {
  pending: ShoppingLine[];
  pendingCents: number;
  purchasedCents: number;
  totalCents: number;
};

/**
 * Recalcula las líneas PENDIENTES de la lista tras un cambio en el menú (R10). Lo comprado ya
 * está en la alacena, así que solo se compra lo que sigue faltando.
 */
export function recalcPending({ dishes, pantry, prices, aiEstimates, purchased, today }: RecalcInput): RecalcResult {
  const { items, totalCents: pendingCents } = buildShoppingList({
    dishes,
    pantry,
    prices,
    today,
    ...(aiEstimates ? { aiEstimates } : {}),
  });
  const purchasedCents = purchased.reduce((sum, item) => sum + item.price_cents, 0);
  return { pending: items, pendingCents, purchasedCents, totalCents: pendingCents + purchasedCents };
}

/** Excedente en centavos si el total rebasa el presupuesto; `null` si cabe. */
export function wouldExceedBudget(totalCents: number, budgetCents: number): number | null {
  return totalCents > budgetCents ? totalCents - budgetCents : null;
}
