import { Droplet, Plus } from "lucide-react";
import { MacroRing } from "@/modules/menu/components/NutritionFacts";
import type { computeTargets } from "../members";
import type { MemberDraft } from "../member-draft";

/** Metas diarias calculadas de un integrante: calorías, macros, IMC, agua y consejos. */
export function TargetsPanel({ draft, targets }: { draft: MemberDraft; targets: ReturnType<typeof computeTargets> }) {
  if (!targets) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-ai-soft p-3 text-sm text-teal-900">
        <Plus aria-hidden className="size-4 shrink-0" />
        Escribe edad, altura y peso para calcular sus calorías y macros recomendados.
      </div>
    );
  }
  const macros = [
    { label: "Proteína", value: targets.protein_g, color: "bg-protein", kcal: targets.protein_g * 4 },
    { label: "Carbohidratos", value: targets.carbs_g, color: "bg-carbs", kcal: targets.carbs_g * 4 },
    { label: "Grasa", value: targets.fat_g, color: "bg-fat", kcal: targets.fat_g * 9 },
  ];
  const total = macros.reduce((sum, macro) => sum + macro.kcal, 0);
  return (
    <section aria-label={`Metas de ${draft.name}`} className="flex flex-col gap-3 rounded-3xl bg-hero p-4 text-white shadow-lg">
      <div className="flex items-center gap-4">
        <MacroRing tone="dark" value={targets.kcal} target={targets.kcal} label={targets.kcal.toLocaleString("es-MX")} sublabel={targets.manual ? "kcal · manual" : "kcal al día"} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {macros.map((macro) => (
            <div key={macro.label} className="flex flex-col gap-1">
              <div className="flex justify-between text-xs">
                <span className="text-white/80">{macro.label}</span>
                <span className="font-bold tabular-nums">{macro.value} g</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                <div className={`h-full rounded-full ${macro.color}`} style={{ width: `${Math.round((macro.kcal / total) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {[
          ["IMC", String(targets.bmi)],
          ["Fibra", `${targets.fiber_g} g`],
          ["Basal", `${targets.bmr}`],
          ["Agua", `${(targets.water_ml / 1000).toLocaleString("es-MX", { maximumFractionDigits: 1 })} l`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white/10 px-1 py-1.5">
            <dt className="text-[10px] text-white/60">{label}</dt>
            <dd className="text-sm font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="flex items-center gap-1.5 text-xs text-white/80">
        <Droplet aria-hidden className="size-3.5" /> {targets.bmiLabel} · gasta ~{targets.tdee.toLocaleString("es-MX")} kcal al día
      </p>
      <p className="text-xs text-white/80">
        {targets.balance === 0
          ? "Meta igual a tu gasto: peso estable."
          : `${targets.balance < 0 ? "Déficit" : "Superávit"} de ${Math.abs(targets.balance).toLocaleString("es-MX")} kcal (${Math.round((Math.abs(targets.balance) / targets.tdee) * 100)} % de tu gasto) · ≈ ${targets.weeklyKg < 0 ? "−" : "+"}${Math.abs(targets.weeklyKg).toLocaleString("es-MX", { maximumFractionDigits: 2 })} kg por semana`}
        {targets.manual ? ` · ajuste manual (según objetivo serían ${targets.autoKcal.toLocaleString("es-MX")} kcal)` : ""}
      </p>
      <ul className="flex flex-col gap-1.5 text-sm text-white/90">
        {targets.tips.map((tip) => (
          <li key={tip} className="flex gap-2"><span aria-hidden>✦</span>{tip}</li>
        ))}
      </ul>
      <p className="text-[11px] text-white/50">Cálculo aproximado (Mifflin-St Jeor). No sustituye a tu nutriólogo.</p>
    </section>
  );
}
