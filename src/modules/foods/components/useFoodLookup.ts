"use client";

import { useMemo, useState } from "react";
import { normalizeName } from "@/core/normalize";
import { postJson } from "@/core/post-json";
import { adviseFood, type AdvisorContext, type FoodAdvice } from "../advisor";
import { findFood, type Food } from "../catalog";
import type { AiFood } from "../schemas";

function fromAi(food: AiFood): Food {
  return {
    name: food.name,
    key: normalizeName(food.name),
    aliases: [],
    category: food.category,
    emoji: food.emoji,
    per100: food.per100,
    unit: food.unit,
    ...(food.piece_g === null ? {} : { pieceG: food.piece_g }),
    tags: food.tags,
  };
}

export type FoodLookup = {
  food: Food | null;
  advice: FoodAdvice | null;
  tip: string | null;
  /** El nombre escrito coincide exactamente con el catálogo (o ya lo analizó la IA). */
  exact: boolean;
  analyzing: boolean;
  analyzeError: string | null;
  analyze: () => Promise<void>;
  reset: () => void;
};

/** Ficha del alimento escrito: primero el catálogo y, si no está, la que estime la IA a pedido. */
export function useFoodLookup(name: string, advisor: AdvisorContext): FoodLookup {
  const [ai, setAi] = useState<{ query: string; food: Food; tip: string } | null>(null);
  const [state, setState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  const catalogFood = useMemo(() => findFood(name), [name]);
  const aiMatch = ai && normalizeName(ai.query) === normalizeName(name) ? ai : null;
  const query = normalizeName(name);
  const exactCatalog = catalogFood !== null && (catalogFood.key === query || catalogFood.aliases.includes(query));
  // Si el catálogo solo encontró algo parecido y la IA ya lo analizó, manda la IA.
  const food = (exactCatalog ? catalogFood : (aiMatch?.food ?? catalogFood)) ?? null;
  const advice = useMemo(() => (name.trim().length >= 2 ? adviseFood(name, food, advisor) : null), [name, food, advisor]);

  async function analyze() {
    setState({ loading: true, error: null });
    const result = await postJson<AiFood>("/api/ai/alimento", { name });
    if (result.ok) {
      setAi({ query: name, food: fromAi(result.data), tip: result.data.tip });
      setState({ loading: false, error: null });
    } else {
      setState({ loading: false, error: result.error.message });
    }
  }

  return {
    food,
    advice,
    tip: exactCatalog ? null : (aiMatch?.tip ?? null),
    exact: exactCatalog || aiMatch !== null,
    analyzing: state.loading,
    analyzeError: state.error,
    analyze,
    reset: () => setAi(null),
  };
}
