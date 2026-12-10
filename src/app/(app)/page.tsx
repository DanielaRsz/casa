import Link from "next/link";
import { CalendarDays, History, RefreshCw, Sparkles } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import { EmptyState } from "@/core/ui/EmptyState";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { DaySelector } from "@/modules/menu/components/DaySelector";
import { DayNutrition } from "@/modules/menu/components/DayNutrition";
import { DishCard } from "@/modules/menu/components/DishCard";
import { MenuTabs } from "@/modules/menu/components/MenuTabs";
import { MacroBar, MacroRing } from "@/modules/menu/components/NutritionFacts";
import { sumNutrition } from "@/modules/menu/lib/nutrition";
import { HouseholdLink } from "@/modules/household/components/HouseholdLink";
import { SharedMenuNotice } from "@/modules/household/components/SharedMenuNotice";
import { averageTargets, selfMember } from "@/modules/household/members";
import { getActiveMenu } from "@/modules/menu/queries";
import { mergeTargets } from "@/modules/health/guidance";
import { getProfile } from "@/modules/profile/queries";
import { BudgetBar } from "@/modules/shopping/components/BudgetBar";
import { getShoppingList } from "@/modules/shopping/queries";
import { daysBetween, formatLongDate, mexicoCityToday } from "@/core/dates";

type Props = { searchParams: Promise<{ dia?: string }> };

/** Inicio: el menú activo por día, con el total de compras (US4). */
export default async function HomePage({ searchParams }: Props) {
  const { supabase, user } = await requireUser();
  const active = await getActiveMenu(supabase, user.id);

  if (!active) {
    return (
      <>
        <Header title="Menú" />
        <div className="px-4 pt-3 empty:hidden">
          <HouseholdLink supabase={supabase} onlyInvitations />
        </div>
        <EmptyState
          icon={CalendarDays}
          title="Genera tu primer menú"
          description="Armamos 15 días de desayuno, comida y cena con lo que tienes en casa y tu presupuesto."
          action={{ href: "/menu/generar", label: "Generar menú" }}
        />
        <Link href="/menu/ejemplos" className="mx-auto min-h-11 content-center text-sm font-medium text-brand underline">
          O usa un menú de ejemplo
        </Link>
        <Link href="/menu/historial" className="mx-auto min-h-11 content-center text-sm text-neutral-600 underline">
          Ver menús anteriores
        </Link>
      </>
    );
  }

  const { menu, dishes } = active;
  const today = mexicoCityToday();
  const { dia } = await searchParams;
  const requested = Number.parseInt(dia ?? "", 10);
  const selected = Number.isInteger(requested)
    ? Math.min(Math.max(requested, 0), 14)
    : Math.min(Math.max(daysBetween(menu.start_date, today), 0), 14);
  const [shopping, profile] = await Promise.all([getShoppingList(supabase, menu), getProfile(supabase, user.id)]);
  const healthTargets = mergeTargets(profile.healthConditions);
  const dayDishes = dishes.filter((dish) => dish.day_index === selected);
  const day = sumNutrition(dayDishes.map((dish) => dish.nutrition));
  const goal = averageTargets(profile.members);
  const cooked = dayDishes.filter((dish) => dish.cooked_at).length;
  const me = selfMember(profile.members);
  const greeting = me ? `Hola, ${me.name.split(" ")[0]}` : "Hola";

  return (
    <>
      <Header title="Menú" />
      <div className="px-4 pt-3 empty:hidden">
        <HouseholdLink supabase={supabase} onlyInvitations />
      </div>
      <MenuTabs active="platillos" />
      <section aria-label="Resumen del día" className="mx-4 mt-3 flex animate-fade-up items-center gap-4 overflow-hidden rounded-3xl bg-hero p-4 text-white shadow-xl">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-white/70 uppercase">
            <Sparkles aria-hidden className="size-3.5" /> Día {selected + 1} de 15
          </p>
          <p className="text-xl leading-tight font-extrabold">{greeting} 👋</p>
          <p className="text-sm text-white/80">
            {cooked}/{dayDishes.length} platillos cocinados · menú del {formatLongDate(menu.start_date)}
          </p>
          {day.missing < dayDishes.length ? <MacroBar nutrition={day.total} className="mt-1 h-2" /> : null}
        </div>
        {day.missing < dayDishes.length ? (
          <MacroRing tone="dark" value={day.total.kcal} target={goal?.kcal ?? day.total.kcal}
            label={day.total.kcal.toLocaleString("es-MX")} sublabel={goal ? `de ${goal.kcal.toLocaleString("es-MX")} kcal` : "kcal"} />
        ) : null}
      </section>
      <DaySelector startDate={menu.start_date} selected={selected} basePath="/" today={today} />
      <main className="flex flex-col gap-3 px-4 pb-4">
        <SharedMenuNotice supabase={supabase} context="menu" />
        <ul className="flex flex-col gap-3">
          {dayDishes.map((dish, index) => (
            <li key={dish.id} className="animate-fade-up" style={{ animationDelay: `${index * 60}ms` }}>
              <DishCard dish={dish} startDate={menu.start_date} healthTargets={healthTargets} />
            </li>
          ))}
        </ul>
        <DayNutrition dishes={dayDishes} healthTargets={healthTargets} members={profile.members} />
        <Link href="/compras" aria-label="Ver lista de compras">
          <BudgetBar {...shopping} />
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/menu/generar" className={buttonClasses("secundario")}>
            <RefreshCw aria-hidden className="size-5" />
            Nuevo menú
          </Link>
          <Link href="/menu/historial" className={buttonClasses("secundario")}>
            <History aria-hidden className="size-5" />
            Historial
          </Link>
        </div>
        <Link href="/recetas?vista=explorar" className="card pressable flex items-center gap-3 p-4">
          <span aria-hidden className="flex size-11 items-center justify-center rounded-2xl bg-ai-gradient text-white shadow-md">
            <Sparkles className="size-5" />
          </span>
          <span className="flex flex-col">
            <span className="font-semibold">Menús y recetas de ejemplo</span>
            <span className="text-sm text-neutral-500">4 menús de 15 días y 60 recetas balanceadas</span>
          </span>
        </Link>
      </main>
    </>
  );
}
