"use client";

import { Crown, LogOut, UserMinus } from "lucide-react";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { leaveHousehold, removeMember, transferOwnership } from "../sharing-actions";
import { canLeave, householdLabel, ROLE_LABEL, type HouseholdAccount, type MyDependent, type MyHousehold, type SentInvitation } from "../sharing";
import { SharedGuardianship } from "./CoGuardians";
import { HouseholdName } from "./HouseholdName";
import { Invitations } from "./HouseholdInvitations";
import type { Act, Run } from "./sharing-ui";

export type Active = MyHousehold & { accounts: HouseholdAccount[]; invitations: SentInvitation[]; dependents: MyDependent[] };

/** Cuentas del hogar activo: transferir la propiedad, quitar a un miembro y salir. */
export function ActiveHousehold({ active, pending, run, act }: { active: Active; pending: boolean; run: Run; act: Act }) {
  const isOwner = active.role === "owner";
  const householdId = active.householdId;
  const others = active.accounts.filter((account) => !account.isMe);
  const leavable = canLeave(active, active.accounts);

  return (
    <>
      <section className="card flex flex-col gap-3 p-4" aria-labelledby="cuentas-hogar">
        <div>
          <h2 id="cuentas-hogar" className="text-base font-semibold break-all">{householdLabel(active)}</h2>
          <p className="text-sm text-neutral-600">
            Cuentas que comparten este hogar. Ser propietario no da acceso a los datos personales de nadie.
          </p>
        </div>
        {isOwner ? <HouseholdName householdId={householdId} name={active.name} act={act} /> : null}
        <ul className="flex flex-col gap-2">
          {active.accounts.map((account) => (
            <li key={account.userId} className="flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium break-all">
                  {account.email} {account.isMe ? <span className="text-neutral-500">(tú)</span> : null}
                </p>
                <p className="flex items-center gap-1 text-xs text-neutral-500">
                  {account.role === "owner" ? <Crown aria-hidden className="size-3.5 text-amber-500" /> : null}
                  {ROLE_LABEL[account.role]}
                </p>
              </div>
              {isOwner && !account.isMe ? (
                <div className="flex flex-wrap gap-2">
                  <ConfirmDialog
                    triggerLabel={<><Crown aria-hidden className="size-4" /> Transferir</>}
                    title="¿Transferir la propiedad?"
                    description={
                      <>
                        <strong className="break-all">{account.email}</strong> será el propietario del hogar y tú pasarás a ser
                        miembro. Los datos del hogar no cambian y nadie obtiene acceso a datos personales. Solo el nuevo
                        propietario podrá devolvértela.
                      </>
                    }
                    confirmLabel="Transferir"
                    onConfirm={async () => {
                      await act(() => transferOwnership({ householdId, userId: account.userId }), "Transferiste la propiedad del hogar.");
                    }}
                  />
                  {account.role === "member" ? (
                    <ConfirmDialog
                      triggerLabel={<><UserMinus aria-hidden className="size-4" /> Quitar</>}
                      triggerVariant="fantasma"
                      title="¿Quitar a esta cuenta del hogar?"
                      description={
                        <>
                          <strong className="break-all">{account.email}</strong> dejará de ver la alacena, los menús, las compras y
                          el recetario de este hogar. Sus datos personales no se tocan.
                        </>
                      }
                      confirmLabel="Quitar"
                      variant="peligro"
                      onConfirm={async () => {
                        await act(() => removeMember({ householdId, userId: account.userId }), "Quitaste a la cuenta del hogar.");
                      }}
                    />
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>

        {leavable && active.accountCount > 1 ? (
          <ConfirmDialog
            triggerLabel={<><LogOut aria-hidden className="size-4" /> Salir de este hogar</>}
            triggerVariant="fantasma"
            title="¿Salir de este hogar?"
            description="Dejarás de ver sus datos domésticos. Lo que agregaste se queda en el hogar. Tus datos personales no se tocan."
            confirmLabel="Salir"
            variant="peligro"
            onConfirm={async () => {
              await act(() => leaveHousehold({ householdId }), "Saliste del hogar.");
            }}
          />
        ) : null}
        {isOwner && !leavable && others.length > 0 ? (
          <p className="text-xs text-neutral-500">Para salir de este hogar, primero transfiere la propiedad a otra cuenta.</p>
        ) : null}
      </section>

      <SharedGuardianship dependents={active.dependents} accounts={active.accounts} pending={pending} run={run} />

      {isOwner ? <Invitations householdId={householdId} invitations={active.invitations} pending={pending} run={run} act={act} /> : null}
    </>
  );
}

