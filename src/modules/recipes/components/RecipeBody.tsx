import type { ReactNode } from "react";
import type { Unit } from "@/core/units";

type Props = {
  ingredients: { name: string; quantity: number; unit: Unit; badge?: string | undefined }[];
  steps: ReactNode;
};

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

/** Ingredientes y pasos; lo comparten el platillo del menú y la receta guardada. */
export function RecipeBody({ ingredients, steps }: Props) {
  return (
    <>
      <section className="card flex flex-col gap-2 p-4">
        <h2 className="text-base font-bold">Ingredientes</h2>
        {ingredients.length === 0 ? (
          <p className="text-sm text-neutral-600">Es un sobrante: solo hay que recalentarlo.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-neutral-100">
            {ingredients.map((item, index) => (
              <li key={`${item.name}-${index}`} className="flex items-center justify-between gap-2 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  {item.name}
                  {item.badge ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">{item.badge}</span>
                  ) : null}
                </span>
                <span className="shrink-0 text-sm text-neutral-600 tabular-nums">
                  {qty.format(item.quantity)} {item.unit}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Preparación paso a paso</h2>
        {steps}
      </section>
    </>
  );
}
