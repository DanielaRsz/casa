"use client";

import type { ReactNode } from "react";

type Props = {
  pressed: boolean;
  onToggle: () => void;
  children: ReactNode;
  disabled?: boolean;
};

/** Chip seleccionable de los catálogos cerrados (área táctil de 44 px). */
export function ChipToggle({ pressed, onToggle, children, disabled }: Props) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onToggle}
      disabled={disabled && !pressed}
      className={`pressable inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-sm font-semibold disabled:opacity-40 ${
        pressed ? "border-brand bg-brand-soft text-brand" : "border-neutral-200 bg-white text-neutral-700"
      }`}
    >
      {children}
    </button>
  );
}

/** Muestra circular de un color del catálogo. */
export function ColorSwatch({ hex, className = "size-4" }: { hex: string; className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 rounded-full ring-1 ring-black/15 ${className}`} style={{ background: hex }} />;
}
