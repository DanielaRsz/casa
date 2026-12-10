"use client";

import { useRef } from "react";
import { Camera, Images, X } from "lucide-react";
import { Button } from "@/core/ui/Button";
import type { CaptureKind } from "../schemas";
import { MAX_PHOTOS, type CapturePhoto } from "./useCaptureFlow";

type Props = {
  kind: CaptureKind;
  onKindChange: (kind: CaptureKind) => void;
  photos: CapturePhoto[];
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
};

const KINDS: { value: CaptureKind; label: string; hint: string }[] = [
  { value: "refri", label: "Refri", hint: "Abre tu refri y toma la foto: reconocemos los ingredientes y actualizamos lo que ya tenías." },
  { value: "productos", label: "Alacena", hint: "Foto de tu despensa o de productos sueltos." },
  { value: "ticket", label: "Ticket", hint: "Foto de tu ticket de compra; luego recortas solo los productos." },
];

/** Selector de fotos: cámara o galería, tipo de captura y miniaturas (máx. 5). */
export function PhotoPicker({ kind, onKindChange, photos, onAdd, onRemove }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const full = photos.length >= MAX_PHOTOS;

  function handle(event: React.ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      onAdd(event.target.files);
    }
    event.target.value = "";
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="grid grid-cols-3 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/5" disabled={photos.length > 0}>
        <legend className="sr-only">Tipo de captura</legend>
        {KINDS.map((option) => (
          <button key={option.value} type="button" aria-pressed={kind === option.value} onClick={() => onKindChange(option.value)}
            className={`min-h-11 rounded-xl text-sm font-semibold ${kind === option.value ? "bg-brand text-white shadow" : "text-neutral-600"}`}>
            {option.label}
          </button>
        ))}
      </fieldset>
      <p className="text-sm text-neutral-600">{KINDS.find((option) => option.value === kind)?.hint}</p>

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => cameraRef.current?.click()} disabled={full}>
          <Camera aria-hidden className="size-5" /> Tomar foto
        </Button>
        <Button variant="secundario" onClick={() => galleryRef.current?.click()} disabled={full}>
          <Images aria-hidden className="size-5" /> Galería
        </Button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handle} />
      <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={handle} />

      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2" aria-label={`${photos.length} de ${MAX_PHOTOS} fotos`}>
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative aspect-square overflow-hidden rounded-xl bg-neutral-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- blob local, no optimizable */}
              <img src={photo.url} alt={`Foto ${index + 1}`} className="size-full object-cover" />
              <button type="button" onClick={() => onRemove(photo.id)} aria-label={`Quitar foto ${index + 1}`}
                className="absolute top-0 right-0 flex size-11 items-center justify-center">
                <span className="flex size-7 items-center justify-center rounded-full bg-black/60 text-white">
                  <X aria-hidden className="size-4" />
                </span>
              </button>
              {kind === "ticket" && photo.cropped ? (
                <span className="absolute bottom-1 left-1 rounded-full bg-emerald-600 px-2 text-xs text-white">Recortado</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {full ? <p className="text-sm text-amber-800">Llegaste al máximo de {MAX_PHOTOS} fotos.</p> : null}
    </div>
  );
}
