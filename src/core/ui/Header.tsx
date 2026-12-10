import Link from "next/link";
import { ChevronLeft, LogOut, Refrigerator, ShieldCheck } from "lucide-react";
import { signOut } from "@/modules/auth/actions";
import { getCurrentAccount } from "@/modules/auth/guards";

type Props = {
  title: string;
  /** Muestra el botón «Volver» hacia esta ruta (necesario en la PWA, que no tiene botón atrás). */
  backHref?: string;
};

const ICON_BUTTON =
  "inline-flex size-11 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 " +
  "focus-visible:outline-2 focus-visible:outline-brand";

/**
 * Cabecera de las pantallas autenticadas (FR-027). A la derecha contiene SOLO «Panel» (visible
 * únicamente para el superadministrador) y «Cerrar sesión». El rol se lee de la cuenta de la
 * petición actual (memorizada), así que cada página solo pasa el título.
 */
export async function Header({ title, backHref }: Props) {
  const { account } = await getCurrentAccount();
  const isSuperadmin = account?.role === "superadmin";

  return (
    <header className="glass sticky top-0 z-20 border-b border-white/60 pt-safe">
      <div className="flex h-14 items-center gap-1 px-2">
        {backHref ? (
          <Link href={backHref} aria-label="Volver" className={ICON_BUTTON}>
            <ChevronLeft aria-hidden className="size-6" />
          </Link>
        ) : (
          <span aria-hidden className="ml-2 mr-1 flex size-8 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-md">
            <Refrigerator className="size-5" />
          </span>
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold tracking-tight">{title}</h1>
        {isSuperadmin ? (
          <Link href="/admin/usuarios" aria-label="Panel de administración" className={ICON_BUTTON}>
            <ShieldCheck aria-hidden className="size-6" />
          </Link>
        ) : null}
        <form action={signOut}>
          <button type="submit" aria-label="Cerrar sesión" className={ICON_BUTTON}>
            <LogOut aria-hidden className="size-6" />
          </button>
        </form>
      </div>
    </header>
  );
}
