"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Power } from "lucide-react";
import { buttonClasses } from "@/core/ui/Button";
import { ConfirmDialog } from "@/core/ui/ConfirmDialog";
import { setUserActive } from "../actions";
import type { AccountRow } from "../queries";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { ResetPasswordDialog } from "./ResetPasswordDialog";

type Props = { account: AccountRow; isSelf: boolean };

const BADGE = "rounded-full px-2 py-0.5 text-xs font-medium";

/** Una cuenta del panel con sus acciones. En la fila propia se ocultan las acciones peligrosas. */
export function UserRow({ account, isSelf }: Props) {
  const [error, setError] = useState<string | null>(null);
  const { id, email, role, active, must_change_password: mustChange } = account;

  async function toggleActive() {
    const result = await setUserActive({ userId: id, active: !active });
    setError(result.ok ? null : result.error.message);
  }

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-neutral-200 p-4">
      <div className="flex flex-col gap-1.5">
        <p className="font-medium break-all">
          {email} {isSelf ? <span className="text-sm font-normal text-neutral-500">(tú)</span> : null}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <span className={`${BADGE} ${active ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200 text-neutral-700"}`}>
            {active ? "Activo" : "Inactivo"}
          </span>
          {role === "superadmin" ? <span className={`${BADGE} bg-brand-soft text-brand`}>Superadmin</span> : null}
          {mustChange ? <span className={`${BADGE} bg-amber-100 text-amber-800`}>Contraseña temporal</span> : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {isSelf ? null : (
          <Link href={`/admin/usuarios/${id}`} className={buttonClasses("secundario")}>
            <Eye aria-hidden className="size-5" />
            Ver datos
          </Link>
        )}
        <ResetPasswordDialog userId={id} email={email} />
        {isSelf ? null : (
          <>
            <ConfirmDialog
              triggerLabel={
                <>
                  <Power aria-hidden className="size-5" />
                  {active ? "Desactivar" : "Reactivar"}
                </>
              }
              title={active ? "¿Desactivar esta cuenta?" : "¿Reactivar esta cuenta?"}
              description={
                active
                  ? `${email} no podrá entrar hasta que la reactives. Sus datos se conservan.`
                  : `${email} podrá volver a entrar con su contraseña.`
              }
              confirmLabel={active ? "Desactivar" : "Reactivar"}
              variant={active ? "peligro" : "primario"}
              onConfirm={toggleActive}
            />
            <DeleteUserDialog userId={id} email={email} />
          </>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </li>
  );
}
