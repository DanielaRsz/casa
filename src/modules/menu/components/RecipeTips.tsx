import { Lightbulb, Sparkles } from "lucide-react";

/** Recomendaciones de la receta (cocina, sobrantes y salud de cada integrante). */
export function RecipeTips({ tips, loading }: { tips: string[]; loading: boolean }) {
  if (tips.length === 0 && !loading) {
    return null;
  }
  return (
    <section aria-label="Recomendaciones" className="flex flex-col gap-3 rounded-3xl bg-ai-soft p-4 ring-1 ring-teal-200">
      <h3 className="flex items-center gap-2 text-base font-bold text-teal-900">
        <span className="flex size-8 items-center justify-center rounded-xl bg-ai-gradient text-white shadow">
          <Lightbulb aria-hidden className="size-4" />
        </span>
        Recomendaciones
      </h3>
      {loading && tips.length === 0 ? (
        <div className="flex flex-col gap-2" aria-busy>
          {[0, 1, 2].map((row) => (
            <div key={row} className="skeleton h-10 rounded-xl" />
          ))}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {tips.map((tip, index) => (
            <li key={index} className="flex gap-2 rounded-2xl bg-white/80 p-3 text-sm leading-relaxed text-neutral-700 shadow-sm">
              <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-ai" />
              {tip}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
