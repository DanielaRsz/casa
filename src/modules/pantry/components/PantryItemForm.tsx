"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, type ButtonVariant } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import type { ActionError } from "@/core/result";
import { UNITS, type Unit } from "@/core/units";
import type { AdvisorContext } from "@/modules/foods/advisor";
import { AiFoodPrompt } from "@/modules/foods/components/AiFoodPrompt";
import { FoodInsight } from "@/modules/foods/components/FoodInsight";
import { FoodSearchInput } from "@/modules/foods/components/FoodSearchInput";
import { useFoodLookup } from "@/modules/foods/components/useFoodLookup";
import { upsertPantryItem } from "../actions";
import type { PantryItem } from "../schemas";

type Props = {
  /** Producto a editar; sin él, es un alta manual. */
  item?: Pick<PantryItem, "id" | "name" | "quantity" | "unit" | "expires_on">;
  /** Nombre con el que arranca un alta (p. ej. lo que se buscó en la alacena y no estaba). */
  initialName?: string;
  triggerLabel: ReactNode;
  triggerVariant?: ButtonVariant;
  triggerClassName?: string;
  /** Hogar (integrantes, padecimientos y restricciones) para los avisos del buscador. */
  advisor: AdvisorContext;
};

const SELECT = "min-h-11 w-full rounded-xl border border-neutral-300 bg-white px-3 text-base";

/**
 * Alta o edición manual de un producto de la alacena, en una hoja inferior (FR-010). Al escribir,
 * sugiere alimentos con sus macros y avisa si alguien del hogar no debe comerlos.
 */
export function PantryItemForm({ item, initialName = "", triggerLabel, triggerVariant = "secundario", triggerClassName, advisor }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(item?.name ?? initialName);
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : "1");
  const [unit, setUnit] = useState<Unit>(item?.unit ?? "pieza");
  const [expiresOn, setExpiresOn] = useState(item?.expires_on ?? "");
  const [error, setError] = useState<ActionError | null>(null);
  const [pending, startTransition] = useTransition();
  const lookup = useFoodLookup(name, advisor);
  const fieldError = (key: string) => error?.fieldErrors?.[key]?.[0];
  const quantityNumber = Number(quantity.replace(",", "."));

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await upsertPantryItem({ id: item?.id, name, quantity, unit, expires_on: expiresOn });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      dialogRef.current?.close();
      if (!item) {
        setName("");
        setQuantity("1");
        setExpiresOn("");
        lookup.reset();
      }
    });
  }

  return (
    <>
      <Button variant={triggerVariant} className={triggerClassName} onClick={() => dialogRef.current?.showModal()}>
        {triggerLabel}
      </Button>
      <dialog ref={dialogRef} aria-label={item ? "Editar producto" : "Agregar producto"}
        className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-0 backdrop:bg-black/40 backdrop:backdrop-blur-sm">
        <form onSubmit={submit} className="flex flex-col gap-4 p-5 pb-safe" noValidate>
          <div aria-hidden className="mx-auto h-1.5 w-10 rounded-full bg-neutral-200" />
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold tracking-tight">{item ? "Editar producto" : "Agregar producto"}</h2>
            <button type="button" aria-label="Cerrar" onClick={() => dialogRef.current?.close()}
              className="flex size-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100">
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <FoodSearchInput value={name} onChange={setName} advisor={advisor} error={fieldError("name")}
            onChoose={(food) => {
              setName(food.name);
              if (!item) {
                setUnit(food.unit);
                setQuantity(food.unit === "g" || food.unit === "ml" ? "250" : "1");
              }
            }} />

          {lookup.food && lookup.advice ? (
            <FoodInsight
              food={lookup.food}
              advice={lookup.advice}
              {...(Number.isFinite(quantityNumber) && quantityNumber > 0 ? { quantity: quantityNumber, unit } : {})}
              tip={lookup.tip}
              onSwap={setName}
            />
          ) : null}
          {name.trim().length >= 3 && !lookup.exact ? <AiFoodPrompt name={name} lookup={lookup} /> : null}

          <div className="grid grid-cols-2 gap-3">
            <Field label="Cantidad" name="quantity" inputMode="decimal" value={quantity}
              onChange={(event) => setQuantity(event.target.value)} error={fieldError("quantity")} />
            <label className="flex flex-col gap-1.5 text-sm font-medium text-neutral-800">
              Unidad
              <select value={unit} onChange={(event) => setUnit(event.target.value as Unit)} className={SELECT}>
                {UNITS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          </div>
          <Field label="Caducidad (opcional)" name="expires_on" type="date" value={expiresOn}
            onChange={(event) => setExpiresOn(event.target.value)} error={fieldError("expires_on")} />
          {error && !error.fieldErrors ? (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error.message}</p>
          ) : null}
          {lookup.advice?.level === "evitar" ? (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              Puedes guardarlo de todos modos, pero alguien de tu hogar no debería comerlo.
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="fantasma" onClick={() => dialogRef.current?.close()} disabled={pending}>Cancelar</Button>
            <Button type="submit" pending={pending}>Guardar</Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
