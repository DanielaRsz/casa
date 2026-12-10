"use client";

import { Sparkles } from "lucide-react";
import { Button } from "@/core/ui/Button";
import type { FoodLookup } from "./useFoodLookup";

/** Invita a analizar con IA lo que no está (exacto) en el catálogo. */
export function AiFoodPrompt({ name, lookup }: { name: string; lookup: FoodLookup }) {
  return (
    <div className="flex flex-col gap-2 rounded-3xl bg-ai-soft p-4 ring-1 ring-teal-200">
      <p className="text-sm text-teal-900">
        {lookup.food
          ? `Te mostramos «${lookup.food.name}», lo más parecido del catálogo. ¿No es lo que buscas?`
          : "No está en nuestro catálogo."}{" "}
        La IA puede darte los macros de «{name.trim()}» y revisar si le conviene a tu hogar.
      </p>
      {!lookup.food && lookup.advice && lookup.advice.reasons.length > 0 ? (
        <ul className="text-sm text-red-700">
          {lookup.advice.reasons.map((reason) => <li key={reason.text}>• {reason.text}</li>)}
        </ul>
      ) : null}
      <Button variant="ia" onClick={() => void lookup.analyze()} pending={lookup.analyzing} className="w-full">
        {lookup.analyzing ? null : <Sparkles aria-hidden className="size-5" />}
        Analizar con IA
      </Button>
      {lookup.analyzeError ? <p role="alert" className="text-sm text-red-700">{lookup.analyzeError}</p> : null}
    </div>
  );
}
