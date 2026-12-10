"use client";

import { TagListInput } from "@/modules/profile/components/TagListInput";
import type { MemberDraft } from "../member-draft";

type Props = { draft: MemberDraft; onChange: (patch: Partial<MemberDraft>) => void };

const RESTRICTION_SUGGESTIONS = ["sin mariscos", "sin gluten", "sin lácteos", "sin cerdo", "vegetariano", "sin cacahuate"];

/** Gustos, rechazos y alergias de un integrante. El menú los respeta para todo el hogar. */
export function MemberTasteFields({ draft, onChange }: Props) {
  const who = draft.name.trim() || "esta persona";
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-neutral-50 p-3">
      <TagListInput label={`Le gusta a ${who}`} hint="Platillos o ingredientes favoritos." values={draft.likes} max={20}
        onChange={(likes) => onChange({ likes })} placeholder="Ej. chilaquiles, aguacate" />
      <TagListInput label={`No le gusta a ${who}`} values={draft.dislikes} max={30}
        onChange={(dislikes) => onChange({ dislikes })} placeholder="Ej. hígado, betabel" />
      <TagListInput label={`Alergias y restricciones de ${who}`} hint="Nunca aparecerán en el menú." values={draft.restrictions}
        max={20} onChange={(restrictions) => onChange({ restrictions })} placeholder="Ej. sin cacahuate"
        suggestions={RESTRICTION_SUGGESTIONS} />
    </div>
  );
}
