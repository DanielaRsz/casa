import type { ActionResult } from "@/core/result";

export type Run = <T>(action: () => Promise<ActionResult<T>>, success: string) => void;
export type Act = <T>(action: () => Promise<ActionResult<T>>, success: string) => Promise<boolean>;
