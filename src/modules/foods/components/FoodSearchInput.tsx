"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { normalizeName } from "@/core/normalize";
import { adviseFood, macroLine, type AdvisorContext } from "../advisor";
import { searchFoods, type Food } from "../catalog";
import { AdviceBadge } from "./FoodInsight";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onChoose: (food: Food) => void;
  advisor: AdvisorContext;
  error?: string | undefined;
};

/** Buscador con autocompletado: sugiere alimentos con sus macros y un aviso para el hogar. */
export function FoodSearchInput({ value, onChange, onChoose, advisor, error }: Props) {
  const [focused, setFocused] = useState(false);
  const suggestions = useMemo(() => (focused ? searchFoods(value) : []), [focused, value]);

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor="pantry-name" className="text-sm font-semibold text-neutral-800">¿Qué agregas?</label>
      <div className={`flex items-center gap-2 rounded-2xl border bg-white px-3 shadow-sm focus-within:outline-2 focus-within:outline-brand ${error ? "border-red-500" : "border-neutral-200"}`}>
        <Search aria-hidden className="size-5 shrink-0 text-neutral-400" />
        <input
          id="pantry-name"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls="pantry-suggestions"
          aria-autocomplete="list"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setFocused(true);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder="Busca: frijol, pechuga, avena…"
          className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none"
        />
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {suggestions.length > 0 ? (
        <ul id="pantry-suggestions" role="listbox" aria-label="Sugerencias"
          className="card absolute top-full right-0 left-0 z-10 mt-1 flex max-h-72 animate-pop flex-col overflow-y-auto p-1.5">
          {suggestions.map((suggestion) => (
            <li key={suggestion.key} role="option" aria-selected={normalizeName(value) === suggestion.key}>
              <button type="button" onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChoose(suggestion);
                  setFocused(false);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-neutral-50">
                <span aria-hidden className="text-2xl">{suggestion.emoji}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{suggestion.name}</span>
                  <span className="text-[11px] text-neutral-500 tabular-nums">{macroLine(suggestion)} /100 g</span>
                </span>
                <AdviceBadge level={adviseFood(suggestion.name, suggestion, advisor).level} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
