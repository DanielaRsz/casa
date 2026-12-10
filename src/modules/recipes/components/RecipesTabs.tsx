import Link from "next/link";

export const RECIPE_VIEWS = [
  { key: "mias", label: "Mis recetas" },
  { key: "explorar", label: "Explorar" },
  { key: "para-ti", label: "Para ti ✨" },
] as const;
export type RecipeView = (typeof RECIPE_VIEWS)[number]["key"];

export function parseView(value: string | undefined): RecipeView {
  return RECIPE_VIEWS.some((view) => view.key === value) ? (value as RecipeView) : "mias";
}

/** Selector «Mis recetas | Explorar | Para ti» del recetario. */
export function RecipesTabs({ active }: { active: RecipeView }) {
  return (
    <nav aria-label="Secciones del recetario" className="px-4 pt-3">
      <div className="grid grid-cols-3 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5">
        {RECIPE_VIEWS.map((view) => (
          <Link
            key={view.key}
            href={`/recetas?vista=${view.key}`}
            aria-current={active === view.key ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${
              active === view.key ? "bg-neutral-900 text-white shadow" : "text-neutral-600"
            }`}
          >
            {view.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
