"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Replace } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { postJson } from "@/core/post-json";
import type { ActionError } from "@/core/result";
import { UNITS, type Unit } from "@/core/units";
import type { StoredIngredient } from "../queries";

type Props = { dishId: string; ingredients: StoredIngredient[]; cooked: boolean };
const SELECT = "min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base";

/** Hoja inferior para sustituir un ingrediente (FR-020). Si rebasa el presupuesto, no se aplica. */
export function SubstituteIngredientSheet({ dishId, ingredients, cooked }: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState(ingredients[0]?.normalized_name ?? "");
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<Unit>(ingredients[0]?.unit ?? "pieza");
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const result = await postJson("/api/ai/sustituir", {
        dishId, ingredient: target, replacement: { name, quantity, unit }, confirm: cooked,
      });
      if (result.ok) {
        dialogRef.current?.close();
        setName("");
        setQuantity("");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  const fieldError = (key: string) => error?.fieldErrors?.[key]?.[0];

  return (
    <>
      <Button variant="secundario" onClick={() => { setError(null); dialogRef.current?.showModal(); }}>
        <Replace aria-hidden className="size-5" />
        Sustituir ingrediente
      </Button>
      <dialog ref={dialogRef} aria-label="Sustituir ingrediente"
        className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-2xl p-0 backdrop:bg-black/40">
        <div className="flex flex-col gap-4 p-5 pb-safe">
          <h2 className="text-lg font-semibold">Sustituir ingrediente</h2>
          {cooked ? <p className="text-sm text-amber-800">Ya está cocinado: no se devolverá nada a tu alacena.</p> : null}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Ingrediente que cambias
            <select value={target} onChange={(event) => setTarget(event.target.value)} className={SELECT}>
              {ingredients.map((item) => (
                <option key={item.normalized_name} value={item.normalized_name}>
                  {item.name} ({item.quantity} {item.unit})
                </option>
              ))}
            </select>
          </label>
          <Field label="Nuevo ingrediente" name="name" value={name} onChange={(event) => setName(event.target.value)}
            placeholder="Ej. lentejas" error={fieldError("replacement")} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cantidad" name="quantity" inputMode="decimal" value={quantity}
              onChange={(event) => setQuantity(event.target.value)} />
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Unidad
              <select value={unit} onChange={(event) => setUnit(event.target.value as Unit)} className={SELECT}>
                {UNITS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          </div>
          {error && !error.fieldErrors?.replacement ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error.message}</p>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="fantasma" onClick={() => dialogRef.current?.close()} disabled={pending}>Cancelar</Button>
            <Button onClick={submit} pending={pending} disabled={name.trim() === "" || quantity === ""}>Sustituir</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
