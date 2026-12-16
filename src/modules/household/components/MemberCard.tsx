"use client";

import { useId } from "react";
import Link from "next/link";
import { ChevronDown, LineChart, Trash2 } from "lucide-react";
import { AVATAR_GRADIENTS, computeTargets, GOAL_INFO, initials } from "../members";
import { parseDraft, type MemberDraft } from "../member-draft";
import { MemberBodyFields, MemberGoalFields } from "./MemberFields";
import { MemberTasteFields } from "./MemberTasteFields";
import { CalorieAdjust } from "./CalorieAdjust";
import { TargetsPanel } from "./TargetsPanel";

/** Los integrantes guardados tienen como id su sujeto personal (uuid); los nuevos, uno temporal. */
const SAVED_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type CardProps = {
  draft: MemberDraft;
  index: number;
  open: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<MemberDraft>) => void;
  onSelfChange: (self: boolean) => void;
  onRemove: (() => void) | undefined;
};

/** Tarjeta plegable de un integrante: resumen arriba y, al abrirla, sus datos y metas. */
export function MemberCard({ draft, index, open, onToggle, onChange, onSelfChange, onRemove }: CardProps) {
  const id = useId();
  const { member, errors } = parseDraft(draft);
  const targets = member ? computeTargets(member) : null;
  const gradient = AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];
  const saved = SAVED_ID.test(draft.id);

  return (
    <li className={`card overflow-hidden transition-shadow ${open ? "ring-2 ring-brand/25" : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-panel`}
        className="flex w-full items-center gap-3 p-3 text-left">
        <span aria-hidden className={`flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-base font-bold text-white shadow-md ${gradient}`}>
          {initials(draft.name)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-bold">
            {draft.name || "Sin nombre"}
            {draft.self ? <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-dark">Tú</span> : null}
          </span>
          <span className="flex flex-wrap gap-1">
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
              {GOAL_INFO[draft.goal].emoji} {GOAL_INFO[draft.goal].label}
            </span>
            {draft.conditions.length > 0 ? (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                {draft.conditions.length} {draft.conditions.length === 1 ? "padecimiento" : "padecimientos"}
              </span>
            ) : null}
            {targets ? (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-dark tabular-nums">
                {targets.kcal.toLocaleString("es-MX")} kcal/día{targets.manual ? " · manual" : ""}
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Faltan datos</span>
            )}
            {targets?.warnings.some((warning) => warning.level === "alto") ? (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">⚠ Revisa su meta</span>
            ) : null}
          </span>
        </span>
        <ChevronDown aria-hidden className={`size-5 shrink-0 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div id={`${id}-panel`} className="flex animate-fade-up flex-col gap-4 border-t border-neutral-100 p-4">
          <label className="flex min-h-11 items-center gap-3 rounded-2xl bg-neutral-50 px-3 text-sm font-semibold text-neutral-800">
            <input type="checkbox" checked={draft.self} onChange={(event) => onSelfChange(event.target.checked)} className="size-5 accent-brand" />
            Soy yo: esta persona es quien usa la cuenta
          </label>
          <MemberBodyFields draft={draft} onChange={onChange} />
          <MemberGoalFields draft={draft} onChange={onChange} />
          <MemberTasteFields draft={draft} onChange={onChange} />
          {errors.length > 0 ? (
            <ul className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
              {errors.map((message) => <li key={message}>{message}</li>)}
            </ul>
          ) : null}

          {saved ? (
            <Link href={`/cuerpo?sujeto=${draft.id}`}
              className="pressable flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white text-sm font-semibold text-brand-dark">
              <LineChart aria-hidden className="size-4" /> Historial de peso y meta
            </Link>
          ) : (
            <p className="text-xs text-neutral-500">Guarda el perfil para registrar su historial de peso en Cuerpo.</p>
          )}

          <TargetsPanel draft={draft} targets={targets} />
          <CalorieAdjust draft={draft} targets={targets} onChange={onChange} />

          {onRemove ? (
            <button type="button" onClick={onRemove}
              className="flex min-h-11 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-red-600 hover:bg-red-50">
              <Trash2 aria-hidden className="size-4" /> Quitar a {draft.name || "este integrante"}
            </button>
          ) : null}
          {onRemove && saved ? (
            <p className="text-center text-xs text-neutral-500">
              {draft.self
                ? "Si quitas tu persona, al guardar se borran tus medidas y tu meta de peso; tu historial de peso se conserva."
                : "Al guardar, se borran sus datos y su historial de peso, salvo que otra cuenta también lo tutele."}
            </p>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
