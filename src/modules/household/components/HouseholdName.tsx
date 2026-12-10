"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { renameHousehold } from "../sharing-actions";
import type { Act } from "./sharing-ui";

/** El owner pone (o quita, si lo deja vacío) el nombre del hogar; las demás cuentas lo ven. */
export function HouseholdName({ householdId, name, act }: { householdId: string; name: string | null; act: Act }) {
  const [value, setValue] = useState(name ?? "");
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      setError(undefined);
      const result = await renameHousehold({ householdId, name: value });
      if (!result.ok) {
        setError(result.error.fieldErrors?.name?.[0] ?? result.error.message);
        return;
      }
      await act(async () => result, value.trim() === "" ? "Quitaste el nombre del hogar." : "Guardaste el nombre del hogar.");
    });
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      <div className="flex-1">
        <Field
          label="Nombre del hogar"
          name="name"
          maxLength={40}
          placeholder="Por ejemplo, Casa Roma"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          error={error}
        />
      </div>
      <Button type="submit" variant="secundario" pending={pending} disabled={value.trim() === (name ?? "")}>
        Guardar
      </Button>
    </form>
  );
}
