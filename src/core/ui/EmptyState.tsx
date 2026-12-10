import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { buttonClasses } from "./Button";

type Props = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { href: string; label: string };
};

/** Estado vacío con icono, texto y una acción opcional (constitución IV). */
export function EmptyState({ icon: Icon, title, description, action }: Props) {
  return (
    <section className="flex animate-fade-up flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-20 animate-float items-center justify-center rounded-3xl bg-brand-gradient text-white shadow-lg">
        <Icon aria-hidden className="size-8" />
      </span>
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      {description ? <p className="text-sm text-neutral-600">{description}</p> : null}
      {action ? (
        <Link href={action.href} className={buttonClasses("primario", "mt-2")}>
          {action.label}
        </Link>
      ) : null}
    </section>
  );
}
