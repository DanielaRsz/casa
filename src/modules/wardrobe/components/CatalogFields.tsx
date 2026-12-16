"use client";

import { Sparkles } from "lucide-react";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  COLOR_INFO,
  COLORS,
  MAX_COLORS,
  OCCASION_LABEL,
  OCCASIONS,
  SEASON_LABEL,
  SEASONS,
  type Category,
  type Occasion,
  type Season,
  type WardrobeColor,
} from "../catalog";
import { ChipToggle, ColorSwatch } from "./ChipToggle";

type Props = {
  category: Category | null;
  onCategory: (value: Category) => void;
  colors: WardrobeColor[];
  onColors: (update: (list: WardrobeColor[]) => WardrobeColor[]) => void;
  seasons: Season[];
  onSeasons: (update: (list: Season[]) => Season[]) => void;
  occasions: Occasion[];
  onOccasions: (update: (list: Occasion[]) => Occasion[]) => void;
  /** Color dominante de la foto, calculado en el navegador (sin IA). */
  suggested: WardrobeColor | null;
  fieldError: (key: string) => string | undefined;
};

export function toggle<T>(list: T[], value: T, max = Infinity): T[] {
  if (list.includes(value)) return list.filter((item) => item !== value);
  return list.length >= max ? list : [...list, value];
}

/** Catálogos cerrados de la ficha: categoría, colores (hasta 3), temporadas y ocasiones. */
export function CatalogFields(props: Props) {
  const { category, onCategory, colors, onColors, seasons, onSeasons, occasions, onOccasions, suggested, fieldError } = props;
  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">Categoría</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((value) => (
            <ChipToggle key={value} pressed={category === value} onToggle={() => onCategory(value)}>
              {CATEGORY_LABEL[value]}
            </ChipToggle>
          ))}
        </div>
        {fieldError("category") ? <p className="text-sm text-red-600">{fieldError("category")}</p> : null}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">Colores (hasta {MAX_COLORS})</legend>
        {suggested && !colors.includes(suggested) ? (
          <button type="button" onClick={() => onColors((list) => toggle(list, suggested, MAX_COLORS))}
            className="pressable inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-brand-soft px-3 text-sm font-semibold text-brand">
            <Sparkles aria-hidden className="size-4" />
            Color de la foto: <ColorSwatch hex={COLOR_INFO[suggested].hex} /> {COLOR_INFO[suggested].label} · Agregar
          </button>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {COLORS.map((value) => (
            <ChipToggle key={value} pressed={colors.includes(value)} disabled={colors.length >= MAX_COLORS}
              onToggle={() => onColors((list) => toggle(list, value, MAX_COLORS))}>
              <ColorSwatch hex={COLOR_INFO[value].hex} /> {COLOR_INFO[value].label}
            </ChipToggle>
          ))}
        </div>
        {fieldError("colors") ? <p className="text-sm text-red-600">{fieldError("colors")}</p> : null}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">Temporada</legend>
        <div className="flex flex-wrap gap-2">
          {SEASONS.map((value) => (
            <ChipToggle key={value} pressed={seasons.includes(value)} onToggle={() => onSeasons((list) => toggle(list, value))}>
              {SEASON_LABEL[value]}
            </ChipToggle>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">Ocasión</legend>
        <div className="flex flex-wrap gap-2">
          {OCCASIONS.map((value) => (
            <ChipToggle key={value} pressed={occasions.includes(value)} onToggle={() => onOccasions((list) => toggle(list, value))}>
              {OCCASION_LABEL[value]}
            </ChipToggle>
          ))}
        </div>
      </fieldset>
    </>
  );
}
