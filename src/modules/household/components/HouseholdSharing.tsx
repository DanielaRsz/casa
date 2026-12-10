"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, House, Mail } from "lucide-react";
import { Button } from "@/core/ui/Button";
import type { ActionError, ActionResult } from "@/core/result";
import { acceptInvitation, declineInvitation, setActiveHousehold } from "../sharing-actions";
import { householdLabel, ROLE_LABEL, type CoGuardianInvitation, type MyHousehold, type ReceivedInvitation } from "../sharing";
import { ReceivedCoGuardian } from "./CoGuardians";
import { ActiveHousehold, type Active } from "./HouseholdAccounts";

type Props = {
  households: MyHousehold[];
  active: Active | null;
  received: ReceivedInvitation[];
  coGuardianInvitations: CoGuardianInvitation[];
};

/** Pantalla Hogar: invitaciones, hogar activo, cuentas del hogar y propiedad (LIFE OS, Fase 5). */
export function HouseholdSharing({ households, active, received, coGuardianInvitations }: Props) {
  const router = useRouter();
  const [error, setError] = useState<ActionError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  /** Ejecuta una acción y muestra su resultado. */
  async function act<T>(action: () => Promise<ActionResult<T>>, success: string): Promise<boolean> {
    setError(null);
    setNotice(null);
    const result = await action();
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setNotice(success);
    router.refresh();
    return true;
  }

  const run = <T,>(action: () => Promise<ActionResult<T>>, success: string) =>
    startTransition(async () => {
      await act(action, success);
    });

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite" className="contents">
        {error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p> : null}
        {notice ? <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
      </div>

      {received.length > 0 ? (
        <section className="card flex flex-col gap-3 p-4" aria-labelledby="invitaciones-recibidas">
          <h2 id="invitaciones-recibidas" className="flex items-center gap-2 text-base font-semibold">
            <Mail aria-hidden className="size-5 text-brand" /> Te invitaron a un hogar
          </h2>
          <ul className="flex flex-col gap-3">
            {received.map((invitation) => (
              <li key={invitation.id} className="flex flex-col gap-2 rounded-2xl border border-neutral-200 p-3">
                <p className="text-sm break-all">
                  {householdLabel({ role: "member", ownerEmails: invitation.ownerEmails, name: invitation.householdName })}
                  {invitation.invitedByEmail ? <span className="text-neutral-500"> · invita {invitation.invitedByEmail}</span> : null}
                </p>
                <p className="text-xs text-neutral-500">
                  Compartirás alacena, precios, menús, compras y recetario. Tus datos personales siguen siendo solo tuyos.
                </p>
                <div className="flex gap-2">
                  <Button pending={pending} onClick={() => run(() => acceptInvitation({ invitationId: invitation.id }), "Te uniste al hogar. Ahora es tu hogar activo.")}>
                    <Check aria-hidden className="size-5" /> Aceptar
                  </Button>
                  <Button variant="fantasma" disabled={pending} onClick={() => run(() => declineInvitation({ invitationId: invitation.id }), "Rechazaste la invitación.")}>
                    Rechazar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ReceivedCoGuardian invitations={coGuardianInvitations} pending={pending} run={run} />

      {households.length > 1 ? (
        <section className="card flex flex-col gap-3 p-4" aria-labelledby="hogar-activo">
          <div>
            <h2 id="hogar-activo" className="text-base font-semibold">Hogar con el que trabajas</h2>
            <p className="text-sm text-neutral-600">La alacena, el menú, las compras y el recetario son los del hogar activo.</p>
          </div>
          <ul className="flex flex-col gap-2">
            {households.map((household) => (
              <li key={household.householdId} className="flex items-center gap-3 rounded-2xl border border-neutral-200 p-3">
                <House aria-hidden className={`size-5 shrink-0 ${household.isActive ? "text-brand" : "text-neutral-400"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium break-all">{householdLabel(household)}</p>
                  <p className="text-xs text-neutral-500">
                    {ROLE_LABEL[household.role]} · {household.accountCount} {household.accountCount === 1 ? "cuenta" : "cuentas"}
                  </p>
                </div>
                {household.isActive ? (
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">Activo</span>
                ) : (
                  <Button variant="secundario" disabled={pending} onClick={() => run(() => setActiveHousehold({ householdId: household.householdId }), "Cambiaste de hogar.")}>
                    Usar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {active ? <ActiveHousehold active={active} pending={pending} run={run} act={act} /> : null}
    </div>
  );
}

