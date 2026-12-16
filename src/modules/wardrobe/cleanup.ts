import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/core/supabase/admin";
import { WARDROBE_BUCKET } from "./catalog";

const BATCH = 500;
const MAX_ROUNDS = 5;

/**
 * Borra las fotos huérfanas del bucket privado `wardrobe` (riesgo 2 de la propuesta): las de
 * prendas, dependientes o cuentas ya eliminados, y las de subidas interrumpidas hace más de una
 * hora. La base decide cuáles son (`wardrobe_orphan_photos`, solo service_role) y aquí se borran
 * con la API de Storage, que es la única vía permitida.
 *
 * ÚNICO uso de la clave de servicio en SmartWardrobe: no lee prendas ni fotos, solo rutas de
 * objetos sin dueño para borrarlos. Nunca falla: devuelve cuántas borró (0 si algo salió mal) y
 * lo que quede se borra en la siguiente llamada.
 */
export async function purgeOrphanWardrobePhotos(): Promise<number> {
  let removed = 0;
  try {
    const admin = createSupabaseAdminClient();
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const { data, error } = await admin.rpc("wardrobe_orphan_photos", { p_limit: BATCH });
      const names = error ? [] : z.array(z.string()).catch([]).parse(data);
      if (names.length === 0) {
        break;
      }
      const { error: removeError } = await admin.storage.from(WARDROBE_BUCKET).remove(names);
      if (removeError) {
        break;
      }
      removed += names.length;
      if (names.length < BATCH) {
        break;
      }
    }
  } catch {
    // La limpieza nunca bloquea la acción principal (borrar un integrante o una cuenta).
  }
  return removed;
}
