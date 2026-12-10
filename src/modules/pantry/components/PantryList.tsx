"use client";

import { useDeferredValue, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import type { AdvisorContext } from "@/modules/foods/advisor";
import { normalizeName } from "@/core/normalize";
import type { PantryItem } from "../schemas";
import { PantryItemCard } from "./PantryItemCard";
import { PantryItemForm } from "./PantryItemForm";

type Filter = "todos" | "por-caducar" | "caducados";

type Props = { items: PantryItem[]; advisor: AdvisorContext };

const FILTERS: { value: Filter; label: string; matches: (item: PantryItem) => boolean }[] = [
  { value: "todos", label: "Todos", matches: () => true },
  { value: "por-caducar", label: "Por caducar", matches: (item) => item.porCaducar },
  { value: "caducados", label: "Caducados", matches: (item) => item.caducado },
];

/** Coincide si cada palabra buscada aparece en el nombre (sin acentos, mayúsculas ni plurales). */
function matchesQuery(item: PantryItem, words: string[]): boolean {
  return words.every((word) => item.normalized_name.includes(word));
}

/**
 * Productos de la alacena con buscador y filtros: así se sabe al momento si algo ya está en casa
 * antes de comprarlo. Si no hay coincidencias, ofrece agregarlo con el nombre buscado.
 */
export function PantryList({ items, advisor }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const deferredQuery = useDeferredValue(query);
  const words = normalizeName(deferredQuery).split(" ").filter(Boolean);
  const byFilter = FILTERS.find((option) => option.value === filter)?.matches ?? (() => true);
  const visible = items.filter((item) => byFilter(item) && matchesQuery(item, words));
  const expired = visible.filter((item) => item.caducado);
  const rest = visible.filter((item) => !item.caducado);
  const searching = words.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <label className="relative block">
          <span className="sr-only">Buscar en tu alacena</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar en tu alacena…"
            enterKeyHint="search"
            autoComplete="off"
            className="card min-h-12 w-full rounded-2xl py-3 pr-12 pl-12 outline-none focus:ring-2 focus:ring-brand"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Borrar búsqueda"
              className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center text-neutral-500">
              <X aria-hidden className="size-5" />
            </button>
          ) : null}
        </label>
        <div role="group" aria-label="Filtrar productos" className="flex gap-2 overflow-x-auto">
          {FILTERS.map((option) => {
            const count = items.filter(option.matches).length;
            const active = filter === option.value;
            return (
              <button key={option.value} type="button" aria-pressed={active} onClick={() => setFilter(option.value)}
                className={`pressable min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${
                  active ? "bg-brand text-white shadow" : "bg-white text-neutral-600 ring-1 ring-black/5"
                }`}>
                {option.label} <span className="tabular-nums opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {searching ? (
        <p role="status" className="text-sm text-neutral-600">
          {visible.length === 0
            ? `No tienes «${deferredQuery.trim()}» en tu alacena.`
            : `${visible.length === 1 ? "Ya tienes 1 producto" : `Ya tienes ${visible.length} productos`} que coinciden con «${deferredQuery.trim()}».`}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-5 text-center">
          <p className="text-sm text-neutral-600">
            {searching ? "Puedes agregarlo ahora para que no se te olvide que lo tienes." : "No hay productos con este filtro."}
          </p>
          {searching ? (
            <PantryItemForm key={deferredQuery} initialName={deferredQuery.trim()} advisor={advisor}
              triggerLabel={<><Plus aria-hidden className="size-5" /> Agregar «{deferredQuery.trim()}»</>} />
          ) : null}
        </div>
      ) : null}

      {expired.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold text-red-700">Caducados ({expired.length})</h2>
          <p className="text-sm text-neutral-600">No se usan en tu menú. Revísalos y quítalos.</p>
          <ul className="flex flex-col gap-2">
            {expired.map((item) => <PantryItemCard key={item.id} item={item} advisor={advisor} />)}
          </ul>
        </section>
      ) : null}
      {rest.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-bold">En tu alacena ({rest.length})</h2>
          <ul className="flex flex-col gap-2">
            {rest.map((item) => <PantryItemCard key={item.id} item={item} advisor={advisor} />)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
