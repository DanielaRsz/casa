import { HeartPulse, TriangleAlert, UsersRound } from "lucide-react";
import { adviseFood, type AdvisorContext } from "@/modules/foods/advisor";
import { findFood } from "@/modules/foods/catalog";
import type { Meal, Nutrition } from "@/modules/menu/schemas";
import {
  AVATAR_GRADIENTS,
  DEFAULT_SHARE,
  formatPortion,
  GOAL_INFO,
  initials,
  MEAL_SHARE,
  memberPortions,
  type HouseholdMember,
} from "../members";

type Props = {
  /** Comida del día; sin ella se toma un tercio de la meta diaria. */
  meal: Meal | null;
  nutrition: Nutrition | null;
  ingredients: { name: string }[];
  members: HouseholdMember[];
  advisor: AdvisorContext;
};

function memberTip(member: HouseholdMember, nutrition: Nutrition, mealProtein: number): string | null {
  if (member.goal === "subir-musculo" && nutrition.protein_g < mealProtein * 0.8) {
    return "Agrega proteína: un huevo, queso panela o una porción extra de frijol.";
  }
  if (member.goal === "bajar-grasa" && nutrition.fat_g > 25) {
    return "Sirve con más verdura y menos aceite, crema o queso.";
  }
  if (member.goal === "bajar-grasa") {
    return "Llena medio plato con verdura y mide la tortilla o el arroz.";
  }
  if (member.goal === "subir-musculo") {
    return "Acompaña con una porción extra de cereal (arroz, tortilla) si te quedas con hambre.";
  }
  return null;
}

/** Recomendaciones personalizadas de un platillo: porción por integrante e ingredientes a vigilar. */
export function DishAdvice({ meal, nutrition, ingredients, members, advisor }: Props) {
  const flagged = ingredients.flatMap((ingredient) => {
    const advice = adviseFood(ingredient.name, findFood(ingredient.name), advisor);
    const reason = advice.reasons.find((item) => item.level === "evitar" || item.level === "moderar");
    return reason ? [{ name: ingredient.name, reason, swaps: advice.swaps }] : [];
  });
  const share = meal ? MEAL_SHARE[meal] : DEFAULT_SHARE;
  const people = nutrition
    ? memberPortions(members, nutrition.kcal, share).map(({ member, index, factor, kcal, targets }) => ({
        member,
        index,
        factor,
        mealKcal: kcal,
        tip: memberTip(member, nutrition, targets.protein_g * share),
      }))
    : [];

  if (flagged.length === 0 && people.length === 0) {
    return null;
  }

  return (
    <section aria-label="Recomendaciones para tu hogar" className="flex flex-col gap-3">
      {people.length > 0 ? (
        <div className="card flex flex-col gap-3 p-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <UsersRound aria-hidden className="size-5 text-ai" /> Para cada quien
          </h2>
          <ul className="flex flex-col gap-3">
            {people.map(({ member, index, factor, mealKcal, tip }) => (
              <li key={member.id} className="flex gap-3">
                <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white ${AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length]}`}>
                  {initials(member.name)}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{member.name}</span>
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
                      {GOAL_INFO[member.goal].emoji} {GOAL_INFO[member.goal].label}
                    </span>
                  </div>
                  <span className="text-sm text-neutral-600">
                    Sírvete <strong className="text-neutral-900">{formatPortion(factor)}</strong> (~{mealKcal} kcal para esta comida).
                  </span>
                  {tip ? <span className="text-xs text-neutral-500">{tip}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {flagged.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-3xl bg-rose-50 p-4 ring-1 ring-rose-200">
          <h2 className="flex items-center gap-2 text-base font-bold text-rose-900">
            <HeartPulse aria-hidden className="size-5" /> Cuida estos ingredientes
          </h2>
          <ul className="flex flex-col gap-2">
            {flagged.map(({ name, reason, swaps }) => (
              <li key={name} className="flex gap-2 rounded-2xl bg-white/80 p-3 text-sm">
                <TriangleAlert aria-hidden className={`mt-0.5 size-4 shrink-0 ${reason.level === "evitar" ? "text-red-600" : "text-amber-600"}`} />
                <span className="flex flex-col gap-0.5">
                  <span><span className="font-semibold">{name}:</span> {reason.text}</span>
                  {swaps.length > 0 ? <span className="text-xs text-neutral-500">Puedes cambiarlo por: {swaps.join(", ")}.</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
