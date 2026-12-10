import type { NextRequest } from "next/server";
import { updateSession } from "@/core/supabase/proxy-session";

// Next.js 16: `proxy.ts` sustituye a `middleware.ts` (research R1).
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Todo excepto los recursos estáticos, los iconos, el manifest y las imágenes.
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
