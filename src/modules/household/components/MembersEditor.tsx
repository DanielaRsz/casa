"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { blankMember } from "../members";
import { toDraft, type MemberDraft } from "../member-draft";
import { MemberCard } from "./MemberCard";

export { parseDraft, toDraft, type MemberDraft } from "../member-draft";

type Props = { members: MemberDraft[]; onChange: (members: MemberDraft[]) => void; error?: string | undefined };

const MAX = 8;
/** Lista editable de integrantes del hogar con sus metas calculadas en vivo. */
export function MembersEditor({ members, onChange, error }: Props) {
  const [open, setOpen] = useState<string | null>(members.length === 1 ? (members[0]?.id ?? null) : null);

  const update = (id: string, patch: Partial<MemberDraft>) =>
    onChange(members.map((member) => (member.id === id ? { ...member, ...patch } : member)));

  function add() {
    if (members.length >= MAX) return;
    const draft = toDraft(blankMember(members.length));
    onChange([...members, draft]);
    setOpen(draft.id);
  }

  // Solo una persona puede ser la cuenta con sesión.
  const setSelf = (id: string, self: boolean) =>
    onChange(members.map((member) => ({ ...member, self: member.id === id ? self : self ? false : member.self })));

  function remove(id: string) {
    if (members.length <= 1) return;
    onChange(members.filter((member) => member.id !== id));
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">Integrantes del hogar</legend>
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-base font-bold">Quiénes comen en casa</p>
          <p className="text-sm text-neutral-500">
            {members.length} {members.length === 1 ? "persona" : "personas"} · toca a cada quien para editar sus datos.
          </p>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {members.map((draft, index) => (
          <MemberCard
            key={draft.id}
            draft={draft}
            index={index}
            open={open === draft.id}
            onToggle={() => setOpen(open === draft.id ? null : draft.id)}
            onChange={(patch) => update(draft.id, patch)}
            onSelfChange={(self) => setSelf(draft.id, self)}
            onRemove={members.length > 1 ? () => remove(draft.id) : undefined}
          />
        ))}
      </ul>

      {members.length < MAX ? (
        <button type="button" onClick={add}
          className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-neutral-300 text-sm font-semibold text-neutral-600 hover:border-brand hover:text-brand">
          <UserPlus aria-hidden className="size-5" /> Agregar integrante
        </button>
      ) : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </fieldset>
  );
}
