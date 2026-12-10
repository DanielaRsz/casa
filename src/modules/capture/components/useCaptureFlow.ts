"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionError, ActionResult } from "@/core/result";
import type { Unit } from "@/core/units";
import { compressImage, ImageError } from "../lib/compress-image";
import { mergeDetections } from "../lib/merge-detections";
import type { CaptureKind, DetectedItem } from "../schemas";

export const MAX_PHOTOS = 5;

export type CapturePhoto = { id: string; blob: Blob; url: string; cropped: boolean };
export type ReviewDraft = {
  key: string;
  name: string;
  quantity: string;
  unit: Unit;
  expires_on: string;
  price: string;
  uncertain: boolean;
  /** Si ya está en la alacena: true actualiza la cantidad, false la suma. Sin valor, decide el tipo de captura. */
  replace?: boolean;
};
export type Phase = "fotos" | "detectando" | "revision" | "confirmada";

let nextKey = 0;
const newKey = () => `k${(nextKey += 1)}`;

function toDraft(item: ReturnType<typeof mergeDetections>[number]): ReviewDraft {
  return {
    key: newKey(),
    name: item.name,
    quantity: String(item.quantity),
    unit: item.unit,
    expires_on: item.expires_on ?? "",
    price: item.unit_price_cents === null ? "" : (item.unit_price_cents / 100).toFixed(2),
    uncertain: item.uncertain,
  };
}

/**
 * Máquina de estados de la captura (data-model § Captura): fotos → (ticket: recorte) →
 * detectando → revisión → confirmada | descartada. Las fotos solo viven aquí y se liberan al
 * terminar (A6). Una petición por foto, en serie, para respetar el límite gratuito.
 */
export function useCaptureFlow() {
  const [kind, setKind] = useState<CaptureKind>("refri");
  const [photos, setPhotos] = useState<CapturePhoto[]>([]);
  const [phase, setPhase] = useState<Phase>("fotos");
  const [items, setItems] = useState<ReviewDraft[]>([]);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState<ActionError | null>(null);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  const releasePhotos = useCallback(() => {
    photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url));
    setPhotos([]);
  }, []);
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);

  async function addFiles(files: FileList | File[]) {
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files).slice(0, Math.max(room, 0));
    if (files.length > room) {
      setError({ code: "VALIDACION", message: `Puedes usar como máximo ${MAX_PHOTOS} fotos por captura.` });
    }
    for (const file of list) {
      try {
        const blob = await compressImage(file);
        setPhotos((current) => [...current, { id: newKey(), blob, url: URL.createObjectURL(blob), cropped: false }]);
      } catch (cause) {
        const message = cause instanceof ImageError ? cause.message : "No pudimos procesar esa foto.";
        setError({ code: "VALIDACION", message });
      }
    }
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      current.filter((photo) => photo.id === id).forEach((photo) => URL.revokeObjectURL(photo.url));
      return current.filter((photo) => photo.id !== id);
    });
  }

  function replacePhoto(id: string, blob: Blob) {
    setPhotos((current) =>
      current.map((photo) => {
        if (photo.id !== id) return photo;
        URL.revokeObjectURL(photo.url);
        return { ...photo, blob, url: URL.createObjectURL(blob), cropped: true };
      }),
    );
  }

  async function detect() {
    setError(null);
    setPhase("detectando");
    const found: DetectedItem[] = [];
    for (const [index, photo] of photos.entries()) {
      setProgress({ current: index + 1, total: photos.length });
      const form = new FormData();
      form.append("photo", photo.blob, "foto.jpg");
      form.append("kind", kind);
      let result: ActionResult<{ items: DetectedItem[] }>;
      try {
        result = (await (await fetch("/api/ai/detectar", { method: "POST", body: form })).json()) as typeof result;
      } catch {
        result = { ok: false, error: { code: "IA_NO_DISPONIBLE", message: "No pudimos conectar. Revisa tu internet." } };
      }
      if (result.ok) {
        found.push(...result.data.items);
      } else if (result.error.code !== "SIN_DETECCION" || photos.length === 1) {
        setError(result.error); // CL9: lo ya detectado se conserva.
        if (result.error.code !== "SIN_DETECCION") break;
      }
    }
    const merged = mergeDetections([...items.map(draftToItem), ...found]);
    setItems(merged.map(toDraft));
    setPhase(merged.length > 0 ? "revision" : "fotos");
    if (merged.length > 0) releasePhotos();
  }

  return {
    kind, setKind, photos, phase, items, setItems, progress, error, setError,
    addFiles, removePhoto, replacePhoto, detect,
    addManualItem: () => {
      setItems((current) => [...current, { key: newKey(), name: "", quantity: "1", unit: "pieza", expires_on: "", price: "", uncertain: false }]);
      setPhase("revision");
      setError(null);
      releasePhotos();
    },
    finish: (confirmed: boolean) => {
      releasePhotos();
      setItems([]);
      setError(null);
      setPhase(confirmed ? "confirmada" : "fotos");
    },
  };
}

export function draftToItem(draft: ReviewDraft) {
  const price = Number.parseFloat(draft.price);
  return {
    name: draft.name,
    quantity: Number.parseFloat(draft.quantity) || 0,
    unit: draft.unit,
    expires_on: draft.expires_on || null,
    unit_price_cents: Number.isFinite(price) && price > 0 ? Math.round(price * 100) : null,
    uncertain: draft.uncertain,
  };
}

