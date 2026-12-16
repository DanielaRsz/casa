"use client";

import { useRef, useState } from "react";
import { Crop } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { cropImage, type CropRect } from "../lib/crop-image";

type Props = {
  url: string;
  blob: Blob;
  index: number;
  total: number;
  onCropped: (blob: Blob) => void;
  /** Textos opcionales para reutilizar el recorte fuera del ticket (SmartWardrobe). */
  title?: string;
  hint?: string;
  alt?: string;
};
type Drag = { mode: "move" | "resize"; startX: number; startY: number; rect: CropRect };

const MIN = 0.1;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Recorte obligatorio del ticket (FR-029): rectángulo arrastrable y redimensionable con el dedo.
 * Solo la zona recortada se envía a la IA.
 */
export function TicketCropper({ url, blob, index, total, onCropped, title, hint, alt = "Ticket a recortar" }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [rect, setRect] = useState<CropRect>({ x: 0.1, y: 0.2, width: 0.8, height: 0.5 });
  const [pending, setPending] = useState(false);

  function begin(event: React.PointerEvent, mode: Drag["mode"]) {
    event.preventDefault();
    event.stopPropagation();
    (event.target as Element).setPointerCapture(event.pointerId);
    drag.current = { mode, startX: event.clientX, startY: event.clientY, rect };
  }

  function move(event: React.PointerEvent) {
    const box = boxRef.current?.getBoundingClientRect();
    const current = drag.current;
    if (!box || !current) return;
    const dx = (event.clientX - current.startX) / box.width;
    const dy = (event.clientY - current.startY) / box.height;
    const r = current.rect;
    if (current.mode === "move") {
      setRect({ ...r, x: clamp(r.x + dx, 0, 1 - r.width), y: clamp(r.y + dy, 0, 1 - r.height) });
    } else {
      setRect({ ...r, width: clamp(r.width + dx, MIN, 1 - r.x), height: clamp(r.height + dy, MIN, 1 - r.y) });
    }
  }

  async function confirm() {
    setPending(true);
    try {
      onCropped(await cropImage(blob, rect));
    } finally {
      setPending(false);
    }
  }

  const pct = (value: number) => `${value * 100}%`;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">{title ?? `Ticket ${index + 1} de ${total}`}</p>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        {hint ?? "Encuadra solo los productos y precios; deja fuera datos de tarjeta, RFC o nombres."}
      </p>
      <div ref={boxRef} className="relative touch-none overflow-hidden rounded-xl bg-neutral-900 select-none"
        onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- blob local, no optimizable */}
        <img src={url} alt={alt} className="block w-full opacity-50" draggable={false} />
        <div onPointerDown={(event) => begin(event, "move")} aria-label="Zona de recorte"
          className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
          style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.width), height: pct(rect.height) }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- blob local, no optimizable */}
          <img src={url} alt="" aria-hidden draggable={false} className="absolute max-w-none"
            style={{ width: pct(1 / rect.width), left: pct(-rect.x / rect.width), top: pct(-rect.y / rect.height) }} />
          <span onPointerDown={(event) => begin(event, "resize")} aria-label="Cambiar tamaño"
            className="absolute -right-1 -bottom-1 flex size-11 items-end justify-end">
            <span className="size-6 rounded-full border-2 border-white bg-brand" />
          </span>
        </div>
      </div>
      <Button onClick={() => void confirm()} pending={pending}>
        <Crop aria-hidden className="size-5" /> Usar recorte
      </Button>
    </div>
  );
}
