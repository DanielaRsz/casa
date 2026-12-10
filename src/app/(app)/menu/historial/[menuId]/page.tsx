import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/core/ui/Header";
import { requireUser } from "@/modules/auth/guards";
import { DaySelector } from "@/modules/menu/components/DaySelector";
import { DayNutrition } from "@/modules/menu/components/DayNutrition";
import { DishCard } from "@/modules/menu/components/DishCard";
import { getMenuById } from "@/modules/menu/queries";
import { mergeTargets } from "@/modules/health/guidance";
import { isOwnHousehold } from "@/modules/household/scope";
import { getProfile, toProfile } from "@/modules/profile/queries";
import { formatLongDate } from "@/core/dates";

export const metadata: Metadata = { title: "Menú anterior" };

/** Detalle de un menú anterior, en solo lectura (FR-023). */
export default async function MenuHistoryDetailPage({ params, searchParams }: PageProps<"/menu/historial/[menuId]">) {
  const { menuId } = await params;
  const { dia } = (await searchParams) as { dia?: string };
  const { supabase, user } = await requireUser();
  const result = await getMenuById(supabase, menuId);
  if (!result) {
    notFound();
  }
  const { menu, dishes } = result;
  const own = await isOwnHousehold(supabase, user.id, menu.household_id);
  const healthTargets = mergeTargets((own ? await getProfile(supabase, user.id) : toProfile(null)).healthConditions);
  const requested = Number.parseInt(dia ?? "0", 10);
  const selected = Number.isInteger(requested) ? Math.min(Math.max(requested, 0), 14) : 0;

  return (
    <>
      <Header title="Menú anterior" backHref="/menu/historial" />
      <p className="px-4 pt-3 text-sm text-neutral-600">
        Del {formatLongDate(menu.start_date)} · Solo lectura
      </p>
      <DaySelector startDate={menu.start_date} selected={selected} basePath={`/menu/historial/${menu.id}`} />
      <ul className="flex flex-col gap-3 px-4 pb-4">
        {dishes
          .filter((dish) => dish.day_index === selected)
          .map((dish) => (
            <li key={dish.id}>
              <DishCard dish={dish} startDate={menu.start_date} healthTargets={healthTargets} />
            </li>
          ))}
      </ul>
      <div className="px-4 pb-4">
        <DayNutrition dishes={dishes.filter((dish) => dish.day_index === selected)} healthTargets={healthTargets} />
      </div>
    </>
  );
}
