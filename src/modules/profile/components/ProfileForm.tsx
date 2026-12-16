"use client";

import { useState, useTransition } from "react";
import { HeartHandshake, UtensilsCrossed, Wallet } from "lucide-react";
import { Button } from "@/core/ui/Button";
import type { ActionError } from "@/core/result";
import { blankMember, householdOnly } from "@/modules/household/members";
import { MembersEditor, parseDraft, toDraft, type MemberDraft } from "@/modules/household/components/MembersEditor";
import { updateProfile } from "../actions";
import type { Profile } from "../schemas";
import { TagListInput } from "./TagListInput";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

const RESTRICTION_SUGGESTIONS = ["sin mariscos", "sin gluten", "sin lácteos", "sin cerdo", "vegetariano"];

/** Integrantes iniciales: los guardados o, en perfiles anteriores, uno por persona del hogar. */
function initialMembers(profile: Profile): MemberDraft[] {
  if (profile.members.length > 0) {
    return profile.members.map(toDraft);
  }
  const count = Math.max(profile.householdSize ?? 1, 1);
  // La primera persona es la cuenta («Soy yo»), como en la migración de la Fase 3.
  return Array.from({ length: count }, (_, index) => toDraft(blankMember(index, [], index === 0)));
}

function SectionTitle({ icon: Icon, title, hint }: { icon: typeof Wallet; title: string; hint: string }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="flex size-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Icon className="size-5" />
      </span>
      <div>
        <h3 className="text-base font-bold">{title}</h3>
        <p className="text-sm text-neutral-500">{hint}</p>
      </div>
    </div>
  );
}

/** Formulario del perfil: presupuesto, integrantes con sus metas y gustos (US3, FR-012). */
export function ProfileForm({ profile }: { profile: Profile }) {
  const [budget, setBudget] = useState(profile.budgetCents === null ? "" : String(profile.budgetCents / 100));
  const [members, setMembers] = useState<MemberDraft[]>(() => initialMembers(profile));
  // Peso de cada integrante tal como se cargó: si no se edita, al guardar vale el vigente.
  const [loadedWeights, setLoadedWeights] = useState(() => new Map(profile.members.map((member) => [member.id, toDraft(member).weightKg])));
  // Aquí solo se edita lo de todo el hogar; lo de cada integrante vive en su tarjeta.
  const [favorites, setFavorites] = useState(() => householdOnly(profile.favoriteDishes, profile.members, "likes"));
  const [disliked, setDisliked] = useState(() => householdOnly(profile.dislikedIngredients, profile.members, "dislikes"));
  const [restrictions, setRestrictions] = useState(() => householdOnly(profile.restrictions, profile.members, "restrictions"));
  const [error, setError] = useState<ActionError | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const fieldError = (name: string) => error?.fieldErrors?.[name]?.[0];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    const invalid = members.map(parseDraft).find((result) => result.member === null);
    if (invalid) {
      setError({ code: "VALIDACION", message: "Revisa los datos de los integrantes.", fieldErrors: { members: invalid.errors } });
      return;
    }
    startTransition(async () => {
      const keepWeightIds = members
        .filter((member) => loadedWeights.has(member.id) && loadedWeights.get(member.id) === member.weightKg)
        .map((member) => member.id);
      const result = await updateProfile({
        budgetCents: budget,
        householdSize: members.length,
        favoriteDishes: favorites,
        dislikedIngredients: disliked,
        restrictions,
        members,
      }, keepWeightIds);
      if (result.ok) {
        // Los integrantes nuevos reciben su identificador definitivo: se guardan una sola vez.
        setMembers(result.data.members.map(toDraft));
        setLoadedWeights(new Map(result.data.members.map((member) => [member.id, toDraft(member).weightKg])));
      }
      setError(result.ok ? null : result.error);
      setSaved(result.ok);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <section className="card flex flex-col gap-4 p-4">
        <SectionTitle icon={Wallet} title="Presupuesto" hint="Lo que quieres gastar en 15 días." />
        <div className="flex items-center rounded-2xl border border-neutral-200 bg-white px-4 shadow-sm focus-within:outline-2 focus-within:outline-brand">
          <span aria-hidden className="text-lg font-bold text-neutral-400">$</span>
          <input
            id="budget"
            aria-label="Presupuesto para 15 días (MXN)"
            inputMode="decimal"
            autoComplete="off"
            placeholder="1500"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            aria-invalid={fieldError("budgetCents") ? true : undefined}
            className="min-w-0 flex-1 bg-transparent px-2 py-3 text-xl font-bold tabular-nums outline-none"
          />
          <span className="text-sm font-semibold text-neutral-400">MXN</span>
        </div>
        {fieldError("budgetCents") ? <p className="text-sm text-red-600">{fieldError("budgetCents")}</p> : null}
      </section>

      <section className="flex flex-col gap-3">
        <MembersEditor members={members} onChange={setMembers} error={fieldError("members") ?? fieldError("householdSize")} />
      </section>

      <section className="card flex flex-col gap-4 p-4">
        <SectionTitle icon={UtensilsCrossed} title="Gustos de todo el hogar" hint="Lo de cada persona va en su tarjeta." />
        <TagListInput label="Platillos favoritos" values={favorites} onChange={setFavorites} max={30}
          placeholder="Ej. enchiladas verdes" error={fieldError("favoriteDishes")} />
        <TagListInput label="No me gusta" values={disliked} onChange={setDisliked} max={50}
          placeholder="Ej. hígado" error={fieldError("dislikedIngredients")} />
      </section>

      <section className="card flex flex-col gap-4 p-4">
        <SectionTitle icon={HeartHandshake} title="Restricciones de todo el hogar" hint="Las alergias de cada quien van en su tarjeta." />
        <TagListInput label="Restricciones" values={restrictions}
          onChange={setRestrictions} max={30} placeholder="Ej. sin cacahuate" suggestions={RESTRICTION_SUGGESTIONS}
          error={fieldError("restrictions")} />
      </section>

      <ErrorDialog error={error} onClose={() => setError(null)} />
      {saved ? (
        <p role="status" className="animate-pop rounded-2xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
          ✓ Perfil guardado. Tu próximo menú usará estas metas.
        </p>
      ) : null}
      <div className="sticky bottom-24 z-10">
        <Button type="submit" pending={pending} className="min-h-14 w-full text-lg">
          Guardar perfil
        </Button>
      </div>
    </form>
  );
}
