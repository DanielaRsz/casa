import Form from "next/form";
import { Filter } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  COLOR_INFO,
  COLORS,
  OCCASION_LABEL,
  OCCASIONS,
  SEASON_LABEL,
  SEASONS,
} from "../catalog";
import type { WardrobeFilters } from "../schemas";

const SELECT =
  "min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base text-neutral-900 " +
  "focus:outline-2 focus:outline-offset-1 focus:outline-brand";

type Props = { subjectId: string; filters: WardrobeFilters };

/** Filtros por categoría, color, temporada y ocasión (GET a /ropa; funciona sin JavaScript). */
export function WardrobeFiltersForm({ subjectId, filters }: Props) {
  return (
    <details className="card p-4" open={Boolean(filters.categoria || filters.color || filters.temporada || filters.ocasion)}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-semibold">
        <Filter aria-hidden className="size-5 text-brand" /> Filtrar
      </summary>
      <Form action="/ropa" className="mt-3 grid grid-cols-2 gap-3">
        <input type="hidden" name="sujeto" value={subjectId} />
        {filters.archivadas ? <input type="hidden" name="archivadas" value="1" /> : null}
        <label className="flex flex-col gap-1 text-sm font-medium">
          Categoría
          <select name="categoria" defaultValue={filters.categoria ?? ""} className={SELECT}>
            <option value="">Todas</option>
            {CATEGORIES.map((value) => <option key={value} value={value}>{CATEGORY_LABEL[value]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Color
          <select name="color" defaultValue={filters.color ?? ""} className={SELECT}>
            <option value="">Todos</option>
            {COLORS.map((value) => <option key={value} value={value}>{COLOR_INFO[value].label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Temporada
          <select name="temporada" defaultValue={filters.temporada ?? ""} className={SELECT}>
            <option value="">Todas</option>
            {SEASONS.map((value) => <option key={value} value={value}>{SEASON_LABEL[value]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Ocasión
          <select name="ocasion" defaultValue={filters.ocasion ?? ""} className={SELECT}>
            <option value="">Todas</option>
            {OCCASIONS.map((value) => <option key={value} value={value}>{OCCASION_LABEL[value]}</option>)}
          </select>
        </label>
        <button type="submit" className={buttonClasses("secundario", "col-span-2")}>Aplicar filtros</button>
      </Form>
    </details>
  );
}
