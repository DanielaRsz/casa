"use client";

import { useState, useTransition } from "react";
import { PackageCheck, Plus } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { confirmCapture } from "@/modules/pantry/actions";
import type { ActionError } from "@/core/result";
import { normalizeName } from "@/core/normalize";
import type { Unit } from "@/core/units";
import { ReviewItemSchema, type CaptureKind } from "../schemas";
import { ReviewItemRow } from "./ReviewItemRow";
import { draftToItem, type ReviewDraft } from "./useCaptureFlow";

/** Producto que ya está en la alacena, para avisar «ya lo tienes» al revisar. */
export type PantryStockItem = { name: string; normalized_name: string; quantity: number; unit: Unit };

type Props = {
  kind: CaptureKind;
  pantry: PantryStockItem[];
  items: ReviewDraft[];
  onItemsChange: (items: ReviewDraft[]) => void;
  onAdd: () => void;
  onDone: (confirmed: boolean) => void;
};

/** Lista combinada y editable antes de guardar en la alacena (FR-008, FR-009). */
export function ReviewList({ kind, pantry, items, onItemsChange, onAdd, onDone }: Props) {
  const [error, setError] = useState<ActionError | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const doubtful = items.filter((item) => item.uncertain).length;
  const ownedOf = (item: ReviewDraft) => {
    const key = normalizeName(item.name);
    return key ? pantry.filter((stock) => stock.normalized_name === key) : [];
  };
  // Escanear el refri es «lo que hay ahora»: por defecto se actualiza lo que ya tenías.
  const replaceOf = (item: ReviewDraft) => ownedOf(item).length > 0 && (item.replace ?? kind === "refri");
  const owned = items.filter((item) => ownedOf(item).length > 0).length;

  function save() {
    const invalid: Record<string, string> = {};
    for (const item of items) {
      const check = ReviewItemSchema.safeParse(draftToItem(item));
      if (!check.success) invalid[item.key] = check.error.issues[0]?.message ?? "Revisa este producto.";
    }
    setRowErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      setError({ code: "VALIDACION", message: "Revisa los productos marcados." });
      return;
    }
    startTransition(async () => {
      const result = await confirmCapture({ kind, items: items.map((item) => ({ ...draftToItem(item), replace: replaceOf(item) })) });
      if (result.ok) {
        onDone(true);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-neutral-600">
        {items.length} {items.length === 1 ? "producto" : "productos"}
        {doubtful > 0 ? ` · ${doubtful} por revisar` : ""} · Corrige lo que haga falta antes de guardar.
      </p>
      {owned > 0 ? (
        <p className="flex items-start gap-2 rounded-2xl bg-brand-soft p-3 text-sm text-brand-dark">
          <PackageCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            <strong>{owned === 1 ? "1 ya lo tenías" : `${owned} ya los tenías`}</strong> en tu alacena y {items.length - owned} {items.length - owned === 1 ? "es nuevo" : "son nuevos"}.
            Elige si actualizas la cantidad o la sumas.
          </span>
        </p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <ReviewItemRow key={item.key} item={item} showPrice={kind === "ticket"} owned={ownedOf(item)} replace={replaceOf(item)} errors={rowErrors[item.key] ? [rowErrors[item.key] ?? ""] : undefined}
            onChange={(next) => onItemsChange(items.map((current) => (current.key === item.key ? next : current)))}
            onRemove={() => onItemsChange(items.filter((current) => current.key !== item.key))} />
        ))}
      </ul>
      <Button variant="fantasma" onClick={onAdd}>
        <Plus aria-hidden className="size-5" /> Agregar producto
      </Button>
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error.message}</p>
      ) : null}
      <div className="sticky bottom-20 grid grid-cols-[1fr_2fr] gap-2 bg-white/95 py-2">
        <Button variant="secundario" onClick={() => onDone(false)} disabled={pending}>Descartar</Button>
        <Button onClick={save} pending={pending} disabled={items.length === 0}>Guardar en alacena</Button>
      </div>
    </div>
  );
}
