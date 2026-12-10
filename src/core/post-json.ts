import type { ActionResult } from "./result";

/** POST JSON a un Route Handler de la app; un fallo de red se traduce a un error en español. */
export async function postJson<T>(url: string, body: unknown): Promise<ActionResult<T>> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await response.json()) as ActionResult<T>;
  } catch {
    return {
      ok: false,
      error: { code: "IA_NO_DISPONIBLE", message: "No pudimos conectar. Revisa tu internet e intenta de nuevo." },
    };
  }
}
