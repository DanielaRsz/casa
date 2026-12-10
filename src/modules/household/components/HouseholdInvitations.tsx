"use client";

import { useState, useTransition, type FormEvent } from "react";
import { UserPlus, X } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Field } from "@/core/ui/Field";
import { cancelInvitation, inviteToHousehold } from "../sharing-actions";
import type { SentInvitation } from "../sharing";
import type { Act, Run } from "./sharing-ui";

/** El owner invita por correo y cancela las invitaciones pendientes. */
export function Invitations({ householdId, invitations, pending, run, act }: { householdId: string; invitations: SentInvitation[]; pending: boolean; run: Run; act: Act }) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [sending, startSending] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    startSending(async () => {
      setEmailError(undefined);
      const result = await inviteToHousehold({ householdId, email });
      if (!result.ok) {
        setEmailError(result.error.fieldErrors?.email?.[0] ?? result.error.message);
        return;
      }
      setEmail("");
      await act(async () => result, "Invitación enviada. La cuenta la verá al entrar en Hogar.");
    });
  }

  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="invitar">
      <div>
        <h2 id="invitar" className="flex items-center gap-2 text-base font-semibold">
          <UserPlus aria-hidden className="size-5 text-brand" /> Invitar a otra cuenta
        </h2>
        <p className="text-sm text-neutral-600">
          Escribe su correo. Si aún no tiene cuenta, el administrador puede crearla con ese correo y verá la invitación al entrar.
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field
          label="Correo"
          name="email"
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
        />
        <Button type="submit" pending={sending} disabled={email.trim() === ""}>
          Invitar
        </Button>
      </form>
      {invitations.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-700">Pendientes</h3>
          <ul className="flex flex-col gap-2">
            {invitations.map((invitation) => (
              <li key={invitation.id} className="flex items-center gap-2 rounded-2xl border border-dashed border-neutral-300 p-3">
                <p className="min-w-0 flex-1 text-sm break-all">{invitation.email}</p>
                <Button
                  variant="fantasma"
                  aria-label={`Cancelar la invitación a ${invitation.email}`}
                  disabled={pending}
                  onClick={() => run(() => cancelInvitation({ invitationId: invitation.id }), "Cancelaste la invitación.")}
                >
                  <X aria-hidden className="size-5" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
