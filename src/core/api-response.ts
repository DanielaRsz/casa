import "server-only";
import { NextResponse } from "next/server";
import { HTTP_STATUS, type ActionResult } from "./result";

/** Responde un `ActionResult` como JSON con el estado HTTP del contrato. */
export function respond<T>(result: ActionResult<T>): NextResponse<ActionResult<T>> {
  return NextResponse.json(result, { status: result.ok ? 200 : HTTP_STATUS[result.error.code] });
}

/** Lee el cuerpo JSON sin lanzar si no es válido. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}
