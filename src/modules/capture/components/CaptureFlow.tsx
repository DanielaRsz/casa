"use client";

import Link from "next/link";
import { CheckCircle2, ScanSearch, ShoppingCart } from "lucide-react";
import { Button, buttonClasses } from "@/core/ui/Button";
import { Spinner } from "@/core/ui/Spinner";
import { PhotoPicker } from "./PhotoPicker";
import { ReviewList, type PantryStockItem } from "./ReviewList";
import { TicketCropper } from "./TicketCropper";
import { useCaptureFlow } from "./useCaptureFlow";
import { explainError } from "@/core/errors/explain";

/** Flujo completo de captura: fotos → (recorte) → detección → revisión → alacena (US2). */
export function CaptureFlow({ pantry }: { pantry: PantryStockItem[] }) {
  const flow = useCaptureFlow();
  const { kind, photos, phase, error } = flow;
  const pendingCrop = kind === "ticket" ? photos.findIndex((photo) => !photo.cropped) : -1;
  const toCrop = pendingCrop >= 0 ? photos[pendingCrop] : undefined;

  if (phase === "confirmada") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
        <CheckCircle2 aria-hidden className="size-12 text-emerald-600" />
        <h2 className="text-lg font-semibold">¡Guardado en tu alacena!</h2>
        <p className="text-sm text-neutral-600">
          Ya sabemos qué tienes: tu lista de compras no te pedirá lo que ya está en casa.
        </p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Link href="/alacena" className={buttonClasses("primario")}>Ver alacena</Link>
          <Button variant="secundario" onClick={() => flow.finish(false)}>Escanear más</Button>
        </div>
        <Link href="/compras" className={buttonClasses("fantasma", "w-full")}>
          <ShoppingCart aria-hidden className="size-5" /> Ver lista de compras
        </Link>
      </div>
    );
  }
  if (phase === "detectando") {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 py-12 text-center">
        <Spinner className="size-10 text-brand" label="Reconociendo ingredientes…" />
        <p className="font-medium">Reconociendo ingredientes · foto {flow.progress.current} de {flow.progress.total}…</p>
        <p className="text-sm text-neutral-500">Las fotos no se guardan; se descartan al terminar.</p>
      </div>
    );
  }

  const errorBox = error ? (
    <div role="alert" className="flex flex-col gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800">
      <p className="font-medium">{error.message}</p>
      <p className="text-xs text-red-700/90"><span className="font-semibold">¿Por qué pasó?</span> {explainError(error).why}</p>
      {error.code === "SIN_DETECCION" ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secundario" onClick={() => flow.setError(null)}>Tomar otra foto</Button>
          <Button variant="secundario" onClick={flow.addManualItem}>Agregar a mano</Button>
        </div>
      ) : null}
    </div>
  ) : null;

  if (phase === "revision") {
    return (
      <div className="flex flex-col gap-3">
        {errorBox}
        <ReviewList kind={kind} pantry={pantry} items={flow.items} onItemsChange={flow.setItems} onAdd={flow.addManualItem} onDone={flow.finish} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {toCrop ? (
        <TicketCropper key={toCrop.id} url={toCrop.url} blob={toCrop.blob} index={pendingCrop} total={photos.length}
          onCropped={(blob) => flow.replacePhoto(toCrop.id, blob)} />
      ) : (
        <PhotoPicker kind={kind} onKindChange={flow.setKind} photos={photos}
          onAdd={(files) => void flow.addFiles(files)} onRemove={flow.removePhoto} />
      )}
      {errorBox}
      {photos.length > 0 && !toCrop ? (
        <Button onClick={() => void flow.detect()} className="min-h-14 text-lg">
          <ScanSearch aria-hidden className="size-6" />
          {kind === "refri" ? "Reconocer ingredientes" : "Detectar productos"} ({photos.length})
        </Button>
      ) : null}
      {photos.length === 0 ? (
        <Button variant="fantasma" onClick={flow.addManualItem}>Prefiero agregarlos a mano</Button>
      ) : null}
    </div>
  );
}
