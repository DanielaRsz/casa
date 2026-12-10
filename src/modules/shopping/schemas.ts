import { z } from "zod";
import { parseMXNToCents } from "@/core/money";

export const MarkInputSchema = z.object({ itemId: z.uuid({ error: "Producto no válido." }) });

/** Corrección del costo de una línea: el usuario escribe el importe en pesos. */
export const CorrectPriceSchema = z.object({
  itemId: z.uuid({ error: "Producto no válido." }),
  lineTotal: z.union([z.string(), z.number()]).transform((value, ctx) => {
    const cents = parseMXNToCents(value);
    if (cents === null || cents > 10_000_000) {
      ctx.addIssue({ code: "custom", message: "Escribe un importe válido mayor que $0." });
      return z.NEVER;
    }
    return cents;
  }),
});
export type CorrectPriceInput = z.input<typeof CorrectPriceSchema>;
