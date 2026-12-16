import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, publicEnv } from "@/core/env-public";

/** Rutas accesibles sin sesión (constitución III: solo las de autenticación y los recursos). */
export function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/registro" ||
    pathname === "/auth/confirmar" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/icons/")
  );
}

/**
 * Refresca la sesión de Supabase en cada petición y redirige a /login si no hay usuario.
 * Las rutas `/api/*` no se redirigen: responden 401 en JSON desde su propio guard.
 * Es solo la primera barrera; cada página, acción y ruta vuelve a autorizar en el servidor.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  if (!isSupabaseConfigured()) {
    // Sin .env.local: deja pasar para que /login muestre cómo configurarlo.
    return isPublicPath(request.nextUrl.pathname)
      ? NextResponse.next({ request })
      : redirectTo(request, "/login");
  }

  let response = NextResponse.next({ request });
  const { supabaseUrl, supabasePublishableKey } = publicEnv();

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // getUser() valida el token con el servidor de Auth; no confiar en getSession() aquí.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  if (!user && !isPublicPath(pathname) && !pathname.startsWith("/api/")) {
    const redirect = redirectTo(request, "/login");
    // Conserva las cookies que Supabase haya actualizado (por ejemplo, al limpiar la sesión).
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  }

  return response;
}

function redirectTo(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  return NextResponse.redirect(url);
}
