"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, Plus, Refrigerator, UserRound, type LucideIcon } from "lucide-react";

type Tab = { href: string; label: string; icon: LucideIcon; isActive: (path: string) => boolean };

const startsWith = (prefix: string) => (path: string) => path === prefix || path.startsWith(`${prefix}/`);

/**
 * Las 4 pestañas fijas (FR-027) y, al centro, el botón flotante para escanear el refri o la
 * alacena. Compras vive dentro de Menú (selector superior), así que no tiene pestaña propia.
 */
const LEFT: Tab[] = [
  {
    href: "/",
    label: "Menú",
    icon: CalendarDays,
    isActive: (path) => path === "/" || startsWith("/compras")(path) || startsWith("/menu")(path),
  },
  {
    href: "/alacena",
    label: "Alacena",
    icon: Refrigerator,
    isActive: (path) => startsWith("/alacena")(path) && !startsWith("/alacena/capturar")(path),
  },
];
const RIGHT: Tab[] = [
  { href: "/recetas", label: "Recetas", icon: BookOpen, isActive: startsWith("/recetas") },
  { href: "/perfil", label: "Perfil", icon: UserRound, isActive: (path) => ["/perfil", "/cuerpo", "/ropa"].some((prefix) => startsWith(prefix)(path)) },
];

function TabLink({ tab, pathname }: { tab: Tab; pathname: string }) {
  const { href, label, icon: Icon, isActive } = tab;
  const active = isActive(pathname);
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`pressable flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-semibold ${
          active ? "bg-brand-soft text-brand" : "text-neutral-500"
        }`}
      >
        <Icon aria-hidden className="size-6" strokeWidth={active ? 2.4 : 1.8} />
        <span className="truncate">{label}</span>
      </Link>
    </li>
  );
}

/** Barra inferior táctil (constitución II): áreas de al menos 44×44 y respeto del indicador de inicio. */
export function BottomNav() {
  const pathname = usePathname();
  const scanning = startsWith("/alacena/capturar")(pathname);

  return (
    <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-3 pb-safe">
      <ul className="glass mb-2 grid grid-cols-5 items-center rounded-3xl border border-white/70 p-1.5 shadow-[0_12px_32px_-12px_rgb(15_23_42/0.35)]">
        {LEFT.map((tab) => <TabLink key={tab.href} tab={tab} pathname={pathname} />)}
        <li className="flex justify-center">
          <Link
            href="/alacena/capturar"
            aria-label="Escanear refri o alacena"
            aria-current={scanning ? "page" : undefined}
            className="pressable -mt-7 flex size-15 items-center justify-center rounded-full bg-brand-gradient text-white shadow-lg ring-4 shadow-green-800/40 ring-white"
          >
            <Plus aria-hidden className="size-8" strokeWidth={2.6} />
          </Link>
        </li>
        {RIGHT.map((tab) => <TabLink key={tab.href} tab={tab} pathname={pathname} />)}
      </ul>
    </nav>
  );
}
