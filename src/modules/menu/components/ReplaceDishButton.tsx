"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { postJson } from "@/core/post-json";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

type Props = { dishId: string; cooked: boolean };

/** Reemplaza el platillo por otro con la IA, respetando restricciones y presupuesto (FR-020). */
export function ReplaceDishButton({ dishId, cooked }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function replace() {
    setPending(true);
    setMessage(null);
    const result = await postJson<{ totalCents: number }>("/api/ai/reemplazar", { dishId, confirm: cooked });
    setPending(false);
    if (result.ok) {
      router.refresh();
    } else {
      setMessage(result.error.message);
    }
  }

  const label = (
    <>
      <Shuffle aria-hidden className="size-5" />
      {pending ? "Buscando otro platillo…" : "Reemplazar"}
    </>
  );

  return (
    <div className="flex flex-col gap-1">
      {cooked ? (
        <ConfirmDialog
          triggerLabel={label}
          title="Este platillo ya está cocinado"
          description="Si lo reemplazas, no se devolverá nada a tu alacena."
          confirmLabel="Reemplazar"
          onConfirm={() => void replace()}
        />
      ) : (
        <Button variant="secundario" onClick={() => void replace()} pending={pending}>
          {label}
        </Button>
      )}
      <ErrorDialog error={message} onClose={() => setMessage(null)} />
    </div>
  );
}
