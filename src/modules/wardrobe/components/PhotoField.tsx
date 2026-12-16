"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Crop, Images, Trash2 } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { TicketCropper } from "@/modules/capture/components/TicketCropper";
import { compressImage, ImageError } from "@/modules/capture/lib/compress-image";
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE_PX, type WardrobeColor } from "../catalog";
import { dominantColor } from "../lib/dominant-color";
import { ErrorDialog } from "@/core/ui/ErrorDialog";

export type PhotoState =
  | { kind: "none" }
  | { kind: "existing"; url: string | null }
  | { kind: "new"; blob: Blob; url: string };

type Props = {
  value: PhotoState;
  onChange: (value: PhotoState) => void;
  /** Color sugerido a partir de la foto nueva (calculado en el navegador, sin IA). */
  onColorSuggested: (color: WardrobeColor | null) => void;
  disabled?: boolean;
};

const HINT = "Toma la foto de la prenda sola, sin personas: extendida o colgada, con buena luz.";

/**
 * Foto opcional de la prenda: cámara o galería (mismo patrón que PhotoPicker), compresión a JPEG
 * de 1024 px sin EXIF (compress-image) y recorte opcional (TicketCropper + crop-image).
 */
export function PhotoField({ value, onChange, onColorSuggested, disabled }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [cropping, setCropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const objectUrl = value.kind === "new" ? value.url : null;

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  async function applyBlob(blob: Blob) {
    const compressed = await compressImage(blob, { maxSide: PHOTO_MAX_SIDE_PX, maxBytes: PHOTO_MAX_BYTES });
    onChange({ kind: "new", blob: compressed, url: URL.createObjectURL(compressed) });
    onColorSuggested(await dominantColor(compressed));
  }

  async function handle(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      await applyBlob(file);
    } catch (caught) {
      setError(caught instanceof ImageError ? caught.message : "No pudimos procesar la foto. Intenta con otra.");
    } finally {
      setBusy(false);
    }
  }

  async function cropped(blob: Blob) {
    setCropping(false);
    setBusy(true);
    try {
      await applyBlob(blob);
    } catch (caught) {
      setError(caught instanceof ImageError ? caught.message : "No pudimos recortar la foto.");
    } finally {
      setBusy(false);
    }
  }

  if (cropping && value.kind === "new") {
    return (
      <TicketCropper url={value.url} blob={value.blob} index={0} total={1} onCropped={(blob) => void cropped(blob)}
        title="Recorta la prenda" hint={HINT} alt="Foto de la prenda a recortar" />
    );
  }

  const previewUrl = value.kind === "new" ? value.url : value.kind === "existing" ? value.url : null;

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium text-neutral-800">Foto (opcional)</legend>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{HINT}</p>
      {value.kind !== "none" ? (
        <div className="relative mx-auto aspect-square w-48 overflow-hidden rounded-2xl bg-neutral-100">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob local o URL firmada privada
            <img src={previewUrl} alt="Foto de la prenda" className="size-full object-cover" />
          ) : (
            <p className="flex size-full items-center justify-center p-4 text-center text-sm text-neutral-500">
              No pudimos cargar la foto.
            </p>
          )}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secundario" onClick={() => cameraRef.current?.click()} pending={busy}>
          <Camera aria-hidden className="size-5" /> {value.kind === "none" ? "Tomar foto" : "Otra foto"}
        </Button>
        <Button variant="secundario" onClick={() => galleryRef.current?.click()} disabled={busy}>
          <Images aria-hidden className="size-5" /> Galería
        </Button>
      </div>
      {value.kind !== "none" ? (
        <div className="grid grid-cols-2 gap-2">
          {value.kind === "new" ? (
            <Button variant="fantasma" onClick={() => setCropping(true)} disabled={busy}>
              <Crop aria-hidden className="size-5" /> Recortar
            </Button>
          ) : <span />}
          <Button variant="fantasma" onClick={() => { onChange({ kind: "none" }); onColorSuggested(null); }} disabled={busy}>
            <Trash2 aria-hidden className="size-5" /> Quitar foto
          </Button>
        </div>
      ) : null}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(event) => void handle(event)} />
      <input ref={galleryRef} type="file" accept="image/*" hidden onChange={(event) => void handle(event)} />
      <ErrorDialog error={error} onClose={() => setError(null)} />
    </fieldset>
  );
}
