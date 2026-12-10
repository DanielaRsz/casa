import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { BottomNav } from "@/core/ui/BottomNav";
import { requireUser } from "@/modules/auth/guards";

/**
 * Zona autenticada: toda ruta exige sesión activa (constitución III). Si la contraseña es
 * temporal, obliga a cambiarla antes de cualquier otra pantalla (FR-003).
 * La cabecera la pinta cada página con su título; `Header` resuelve sola si mostrar «Panel».
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { account } = await requireUser();
  if (account.must_change_password) {
    redirect("/cambiar-contrasena");
  }

  return (
    <>
      <div className="flex flex-1 flex-col pb-28">{children}</div>
      <BottomNav />
    </>
  );
}
