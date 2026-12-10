import type { Metadata } from "next";
import Link from "next/link";
import { Leaf, PackageCheck, PartyPopper, ShoppingCart } from "lucide-react";
import { EmptyState } from "@/core/ui/EmptyState";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { MenuTabs } from "@/modules/menu/components/MenuTabs";
import { getActiveMenu } from "@/modules/menu/queries";
import { getPantry } from "@/modules/pantry/queries";
import { BudgetBar } from "@/modules/shopping/components/BudgetBar";
import { OverBudgetBanner } from "@/modules/shopping/components/OverBudgetBanner";
import { ShoppingItemRow } from "@/modules/shopping/components/ShoppingItemRow";
import { getShoppingList } from "@/modules/shopping/queries";
import { buildShoppingList, priceKey } from "@/modules/shopping/lib/build-shopping-list";
import { mexicoCityToday } from "@/core/dates";
import { toBaseUnit } from "@/core/units";

export const metadata: Metadata = { title: "Compras" };

const qty = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 2 });

/**
 * Lista de compras del menú activo (US4, US5). La lista se arma al generar el menú; si después
 * escaneas el refri o agregas productos, aquí se cruza con la alacena actual para que no compres
 * lo que ya tienes.
 */
export default async function ShoppingPage() {
  const { supabase, user } = await requireUser();
  const active = await getActiveMenu(supabase, user.id);

  if (!active) {
    return (
      <>
        <Header title="Menú" />
        <MenuTabs active="compras" />
        <EmptyState icon={ShoppingCart} title="Aún no hay lista de compras"
          description="Genera tu menú y armamos la lista con lo que te falta."
          action={{ href: "/menu/generar", label: "Generar menú" }} />
      </>
    );
  }

  const [list, pantry] = await Promise.all([getShoppingList(supabase, active.menu), getPantry(supabase, user.id)]);
  // Lo que HOY sigue faltando = platillos sin cocinar − alacena actual (incluye lo ya comprado y
  // lo escaneado después de generar el menú). Lo que la lista pide de más, ya lo tienes en casa.
  const missingNow = new Map(
    buildShoppingList({
      dishes: active.dishes.map((dish) => ({ ingredients: dish.ingredients, cooked: dish.cooked_at !== null })),
      pantry,
      prices: new Map(),
      today: mexicoCityToday(),
    }).items.map((line) => [priceKey(line.normalized_name, line.unit), line.quantity]),
  );
  const haveOf = (item: (typeof list.items)[number]) => {
    const unit = toBaseUnit(1, item.unit).unit;
    const missing = missingNow.get(priceKey(item.normalized_name, unit)) ?? 0;
    return Math.max(item.quantity - missing, 0);
  };

  const pending = list.items.filter((item) => item.purchased_at === null);
  const purchased = list.items.filter((item) => item.purchased_at !== null);
  const covered = pending.filter((item) => haveOf(item) >= item.quantity - 1e-9);
  const toBuy = pending.filter((item) => haveOf(item) < item.quantity - 1e-9);
  const savedCents = covered.reduce((sum, item) => sum + item.price_cents, 0);

  return (
    <>
      <Header title="Menú" />
      <MenuTabs active="compras" />
      <main className="flex flex-col gap-4 px-4 py-4">
        {list.status === "excedido" ? <OverBudgetBanner overBudgetCents={list.overBudgetCents} /> : null}
        <BudgetBar {...list} />

        <p className="flex items-start gap-2 rounded-2xl bg-brand-soft p-3 text-sm text-brand-dark">
          <Leaf aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            Optimizada con tu alacena para no desperdiciar ni comprar de más.{" "}
            <Link href="/alacena/capturar" className="font-semibold underline">Escanea tu refri</Link> para actualizarla.
          </span>
        </p>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <span className="card px-2 py-3"><strong className="block text-xl tabular-nums">{toBuy.length}</strong>por comprar</span>
          <span className="card px-2 py-3 text-brand-dark"><strong className="block text-xl tabular-nums">{covered.length}</strong>ya tienes</span>
          <span className="card px-2 py-3 text-neutral-500"><strong className="block text-xl tabular-nums">{purchased.length}</strong>comprados</span>
        </div>

        {toBuy.length === 0 ? (
          <EmptyState icon={PartyPopper} title="¡Ya tienes todo!"
            description="Con lo que hay en tu alacena alcanza para tu menú." />
        ) : (
          <section className="card flex flex-col gap-1 p-4">
            <h2 className="text-base font-bold">Por comprar ({toBuy.length})</h2>
            <p className="text-sm text-neutral-600">Toca un precio para corregirlo con lo que pagaste.</p>
            <ul className="flex flex-col">
              {toBuy.map((item) => <ShoppingItemRow key={item.id} item={item} editable have={haveOf(item)} />)}
            </ul>
          </section>
        )}

        {covered.length > 0 ? (
          <section className="card flex flex-col gap-2 p-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-brand-dark">
              <PackageCheck aria-hidden className="size-5" /> Ya lo tienes, no lo compres ({covered.length})
            </h2>
            <p className="text-sm text-neutral-600">
              Está en tu alacena{savedCents > 0 ? `: te ahorras unos $${qty.format(savedCents / 100)}` : ""}.
            </p>
            <ul className="flex flex-col">
              {covered.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 border-b border-neutral-100 py-2 last:border-b-0">
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="shrink-0 text-sm text-neutral-500">
                    {qty.format(item.quantity)} {item.unit} · en tu alacena
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {purchased.length > 0 ? (
          <section className="card flex flex-col gap-1 p-4">
            <h2 className="text-base font-bold text-neutral-500">Comprados ({purchased.length})</h2>
            <ul className="flex flex-col">
              {purchased.map((item) => <ShoppingItemRow key={item.id} item={item} editable />)}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}
