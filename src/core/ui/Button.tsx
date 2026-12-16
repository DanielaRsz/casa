import type { ButtonHTMLAttributes, Ref } from "react";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primario" | "secundario" | "peligro" | "fantasma" | "ia";

const VARIANTS: Record<ButtonVariant, string> = {
  primario: "bg-brand-gradient text-white shadow-[0_10px_24px_-10px_rgb(46_125_50/0.6)] hover:brightness-105",
  secundario: "border border-neutral-200 bg-white text-neutral-900 shadow-sm hover:bg-neutral-50",
  peligro: "bg-red-600 text-white shadow-[0_10px_24px_-12px_rgb(220_38_38/0.7)] hover:bg-red-700",
  fantasma: "bg-transparent text-neutral-700 hover:bg-neutral-100",
  ia: "bg-ai-gradient text-white shadow-[0_10px_24px_-10px_rgb(99_102_241/0.7)] hover:brightness-105",
};

/** Clases comunes de botón; también las usan los enlaces con aspecto de botón. */
export function buttonClasses(variant: ButtonVariant = "primario", className = ""): string {
  return [
    // min-h-11 = 44 px: área táctil mínima (constitución II).
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-base font-semibold",
    "pressable disabled:cursor-not-allowed disabled:opacity-60",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
    VARIANTS[variant],
    className,
  ].join(" ");
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  /** Muestra el spinner y deshabilita el botón mientras termina una acción. */
  pending?: boolean;
};

export function Button({ variant = "primario", pending = false, className, disabled, children, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={buttonClasses(variant, className)}
    >
      {pending ? <Spinner className="size-5" label="Procesando…" /> : null}
      {children}
    </button>
  );
}
