"use client";

import { useState } from "react";
import { Check, ShieldPlus, X } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { acceptCoGuardian, discardCoGuardianInvitation, inviteCoGuardian } from "../sharing-actions";
import type { CoGuardianInvitation, HouseholdAccount, MyDependent } from "../sharing";
import type { Run } from "./sharing-ui";

/** Invitaciones de cotutela recibidas: aceptar da acceso a los datos personales del integrante. */
export function ReceivedCoGuardian({ invitations, pending, run }: { invitations: CoGuardianInvitation[]; pending: boolean; run: Run }) {
  if (invitations.length === 0) {
    return null;
  }
  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="cotutela-recibida">
      <h2 id="cotutela-recibida" className="flex items-center gap-2 text-base font-semibold">
        <ShieldPlus aria-hidden className="size-5 text-brand" /> Te invitaron a compartir una tutela
      </h2>
      <ul className="flex flex-col gap-3">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="flex flex-col gap-2 rounded-2xl border border-neutral-200 p-3">
            <p className="text-sm break-all">
              <strong>{invitation.dependentName ?? "Un integrante"}</strong>
              {invitation.householdName ? ` · ${invitation.householdName}` : null}
              {invitation.invitedByEmail ? <span className="text-neutral-500"> · invita {invitation.invitedByEmail}</span> : null}
            </p>
            <p className="text-xs text-neutral-500">
              Como tutor, verás y podrás editar sus datos personales (medidas, padecimientos y gustos) desde Perfil.
            </p>
            <div className="flex gap-2">
              <Button pending={pending} onClick={() => run(() => acceptCoGuardian({ invitationId: invitation.id }), "Ahora compartes la tutela.")}>
                <Check aria-hidden className="size-5" /> Aceptar
              </Button>
              <Button variant="fantasma" disabled={pending} onClick={() => run(() => discardCoGuardianInvitation({ invitationId: invitation.id }), "Rechazaste la invitación.")}>
                Rechazar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Props = { dependents: MyDependent[]; accounts: HouseholdAccount[]; pending: boolean; run: Run };

/** Integrantes que la cuenta tutela en el hogar activo: sus tutores y a quién invitar a compartirla. */
export function SharedGuardianship({ dependents, accounts, pending, run }: Props) {
  if (dependents.length === 0) {
    return null;
  }
  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="tutela-compartida">
      <div>
        <h2 id="tutela-compartida" className="text-base font-semibold">Tutela compartida</h2>
        <p className="text-sm text-neutral-600">
          Los integrantes que tutelas. Puedes invitar a otra cuenta del hogar a ser también su tutora; si luego quitas a un
          integrante de tu lista, lo conservan los demás tutores.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {dependents.map((dependent) => (
          <Dependent key={dependent.subjectId} dependent={dependent} accounts={accounts} pending={pending} run={run} />
        ))}
      </ul>
    </section>
  );
}

function Dependent({ dependent, accounts, pending, run }: { dependent: MyDependent } & Omit<Props, "dependents">) {
  const taken = new Set([...dependent.guardianEmails, ...dependent.pending.map((invitation) => invitation.email)]);
  const candidates = accounts.filter((account) => !account.isMe && !taken.has(account.email));
  const [userId, setUserId] = useState("");

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-neutral-200 p-3">
      <p className="text-sm font-semibold">{dependent.name}</p>
      <p className="text-xs break-all text-neutral-500">Tutores: {dependent.guardianEmails.join(", ")}</p>
      {dependent.pending.map((invitation) => (
        <div key={invitation.id} className="flex items-center gap-2 text-xs text-neutral-600">
          <span className="min-w-0 flex-1 break-all">Invitación pendiente: {invitation.email}</span>
          <Button
            variant="fantasma"
            aria-label={`Cancelar la invitación a ${invitation.email}`}
            disabled={pending}
            onClick={() => run(() => discardCoGuardianInvitation({ invitationId: invitation.id }), "Cancelaste la invitación.")}
          >
            <X aria-hidden className="size-5" />
          </Button>
        </div>
      ))}
      {candidates.length > 0 ? (
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={`cotutor-${dependent.subjectId}`}>
            Cuenta que invitas a compartir la tutela de {dependent.name}
          </label>
          <select
            id={`cotutor-${dependent.subjectId}`}
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-neutral-300 bg-white px-3 text-base"
          >
            <option value="">Elegir cuenta…</option>
            {candidates.map((account) => (
              <option key={account.userId} value={account.userId}>
                {account.email}
              </option>
            ))}
          </select>
          <Button
            variant="secundario"
            disabled={pending || userId === ""}
            onClick={() => {
              run(() => inviteCoGuardian({ subjectId: dependent.subjectId, userId }), "Invitación enviada.");
              setUserId("");
            }}
          >
            Invitar
          </Button>
        </div>
      ) : null}
    </li>
  );
}
