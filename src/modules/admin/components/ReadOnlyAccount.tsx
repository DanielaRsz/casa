import { formatLongDate } from "@/core/dates";
import type { AccountRow } from "../queries";

/** Datos de la cuenta, en solo lectura (FR-026). */
export function ReadOnlyAccount({ account }: { account: AccountRow }) {
  const rows: [string, string][] = [
    ["Correo", account.email],
    ["Rol", account.role === "superadmin" ? "Superadministrador" : "Usuario"],
    ["Estado", account.active ? "Activa" : "Desactivada"],
    ["Contraseña", account.must_change_password ? "Temporal (debe cambiarla)" : "Propia"],
    ["Alta", formatLongDate(account.created_at.slice(0, 10))],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-neutral-500">{label}</dt>
          <dd className="break-all">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
