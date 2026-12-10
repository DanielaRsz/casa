import { ThinkingLevel } from "@google/genai";
import { requireUserForApi } from "@/modules/auth/guards";
import { CaptureKindSchema, DetectionResponseSchema } from "@/modules/capture/schemas";
import { respond } from "@/core/api-response";
import { callStructured } from "@/core/ai/call-structured";
import { detectionPrompt } from "@/core/ai/prompts/deteccion";
import { consumeQuota } from "@/core/ai/quota";
import { mexicoCityToday } from "@/core/dates";
import { normalizeName } from "@/core/normalize";
import { fail, ok } from "@/core/result";

export const maxDuration = 60;

const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;

/**
 * Detecta productos en UNA foto (FR-006, FR-007). La foto solo vive en memoria durante la
 * petición: NO se guarda ni se escribe en logs (A6, FR-011).
 */
export async function POST(request: Request) {
  const auth = await requireUserForApi();
  if (!auth.ok) {
    return respond(auth);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return respond(fail("VALIDACION", { message: "No recibimos la foto. Intenta de nuevo." }));
  }
  const photo = form.get("photo");
  const kind = CaptureKindSchema.safeParse(form.get("kind"));
  if (!(photo instanceof Blob) || photo.type !== "image/jpeg" || photo.size === 0 || !kind.success) {
    return respond(fail("VALIDACION", { message: "La foto no es válida. Intenta con otra." }));
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    return respond(fail("VALIDACION", { message: "La foto es demasiado pesada. Intenta con otra." }));
  }

  const quota = await consumeQuota(auth.data.supabase, "deteccion");
  if (!quota.ok) {
    return respond(quota);
  }

  const base64 = Buffer.from(await photo.arrayBuffer()).toString("base64");
  const result = await callStructured({
    schema: DetectionResponseSchema,
    prompt: detectionPrompt(kind.data, mexicoCityToday()),
    images: [{ mimeType: "image/jpeg", base64 }],
    imagePurpose: kind.data === "ticket" ? "ticket" : "alimentos",
    thinkingLevel: ThinkingLevel.MINIMAL,
  });
  if (!result.ok) {
    return respond(result);
  }

  const items = result.data.items.map((item) => ({
    ...item,
    normalized_name: normalizeName(item.normalized_name || item.name),
    unit_price_cents: kind.data === "ticket" ? item.unit_price_cents : null,
  }));
  if (items.length === 0) {
    return respond(fail("SIN_DETECCION"));
  }
  return respond(ok({ items }));
}
