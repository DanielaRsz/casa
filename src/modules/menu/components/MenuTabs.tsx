import Link from "next/link";

type Props = { active: "platillos" | "compras" };

const TABS = [
  { key: "platillos", label: "Platillos", href: "/" },
  { key: "compras", label: "Compras", href: "/compras" },
] as const;

/** Control segmentado «Platillos | Compras» dentro de la pestaña Menú (FR-027). */
export function MenuTabs({ active }: Props) {
  return (
    <nav aria-label="Secciones del menú" className="px-4 pt-3">
      <div className="grid grid-cols-2 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5">
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active === tab.key ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${
              active === tab.key ? "bg-neutral-900 text-white shadow" : "text-neutral-600"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
