import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/core/supabase/server";

/**
 * Destino del enlace de confirmación del registro (D9). Supabase Auth redirige aquí con `code`
 * (flujo PKCE): se cambia por la sesión y se entra al inicio. Sin código o con uno inválido o
 * vencido, vuelve a /login con un aviso.
 */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const target = request.nextUrl.clone();
  target.search = "";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      target.pathname = "/";
      return NextResponse.redirect(target);
    }
  }
  target.pathname = "/login";
  target.searchParams.set("motivo", "enlace");
  return NextResponse.redirect(target);
}
