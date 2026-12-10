import type { Metadata } from "next";
import { Users } from "lucide-react";
import { EmptyState } from "@/core/ui/EmptyState";
import { Header } from "@/core/ui/Header";
import { requireSuperadmin } from "@/modules/auth/guards";
import { CreateUserForm } from "@/modules/admin/components/CreateUserForm";
import { UserRow } from "@/modules/admin/components/UserRow";
import { listAccounts } from "@/modules/admin/queries";

export const metadata: Metadata = { title: "Usuarios" };

/** Panel del superadministrador: alta, baja, bloqueo y restablecimiento de cuentas (FR-002). */
export default async function UsersPage() {
  const { user } = await requireSuperadmin();
  const accounts = await listAccounts();
  const onlySelf = accounts.every((account) => account.id === user.id);

  return (
    <>
      <Header title="Usuarios" backHref="/" />
      <main className="flex flex-col gap-6 px-4 py-4">
        <CreateUserForm />
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Cuentas ({accounts.length})</h2>
          {onlySelf ? (
            <EmptyState
              icon={Users}
              title="Todavía no hay más cuentas"
              description="Crea una cuenta para cada persona de tu hogar."
            />
          ) : null}
          <ul className="flex flex-col gap-3">
            {accounts.map((account) => (
              <UserRow key={account.id} account={account} isSelf={account.id === user.id} />
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
