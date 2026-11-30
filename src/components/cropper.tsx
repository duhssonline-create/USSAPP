import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

type Crop = { x: number; y: number; w: number; h: number };

export function ImageCropper({
  file,
  onUse,
  onCancel,
}: {
  file: File;
  onUse: (dataUrl: string) => void;
  onCancel: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [crop, setCrop] = useState<Crop>({ x: 40, y: 40, w: 220, h: 160 });
  const drag = useRef<{ kind: "pan" | "move" | "resize"; x: number; y: number; crop: Crop; pan: { x: number; y: number } } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setReady(true);
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const view = viewRef.current;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!view || !canvas || !img || !ready) return;
    const w = view.clientWidth;
    const h = view.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, img, w, h, pan, zoom, rotation);
  }, [ready, zoom, rotation, pan]);

  function exportCrop() {
    const view = viewRef.current;
    const img = imgRef.current;
    if (!view || !img) return;
    const w = view.clientWidth;
    const h = view.clientHeight;
    const off = document.createElement("canvas");
    const scale = 2;
    off.width = Math.round(w * scale);
    off.height = Math.round(h * scale);
    const ctx = off.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawScene(ctx, img, w, h, pan, zoom, rotation);
    const sw = Math.max(1, crop.w) * scale;
    const sh = Math.max(1, crop.h) * scale;
    const maxW = 1400;
    const down = Math.min(1, maxW / sw);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sw * down));
    out.height = Math.max(1, Math.round(sh * down));
    const octx = out.getContext("2d");
    if (!octx) return;
    octx.drawImage(off, crop.x * scale, crop.y * scale, sw, sh, 0, 0, out.width, out.height);
    onUse(out.toDataURL("image/jpeg", 0.82));
  }

  function pointerDown(kind: "pan" | "move" | "resize") {
    return (event: React.PointerEvent) => {
      event.stopPropagation();
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
      drag.current = { kind, x: event.clientX, y: event.clientY, crop, pan };
    };
  }

  function pointerMove(event: React.PointerEvent) {
    const start = drag.current;
    const view = viewRef.current;
    if (!start || !view) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (start.kind === "pan") {
      setPan({ x: start.pan.x + dx, y: start.pan.y + dy });
      return;
    }
    const maxW = view.clientWidth;
    const maxH = view.clientHeight;
    if (start.kind === "move") {
      const x = clamp(start.crop.x + dx, 0, maxW - start.crop.w);
      const y = clamp(start.crop.y + dy, 0, maxH - start.crop.h);
      setCrop({ ...start.crop, x, y });
      return;
    }
    const w = clamp(start.crop.w + dx, 48, maxW - start.crop.x);
    const h = clamp(start.crop.h + dy, 48, maxH - start.crop.y);
    setCrop({ ...start.crop, w, h });
  }

  function pointerUp() {
    drag.current = null;
  }

  return (
    <div className="space-y-3">
      <div
        ref={viewRef}
        className="relative h-80 w-full overflow-hidden rounded-md bg-navy touch-none"
        onPointerDown={pointerDown("pan")}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
      >
        <canvas ref={canvasRef} className="h-full w-full" />
        <div
          className="absolute border-2 border-on-navy shadow-[0_0_0_999px_rgba(14,42,74,0.45)]"
          style={{ left: crop.x, top: crop.y, width: crop.w, height: crop.h }}
          onPointerDown={pointerDown("move")}
        >
          <button
            type="button"
            aria-label="Resize crop"
            className="absolute right-0 bottom-0 h-11 w-11 translate-x-1/3 translate-y-1/3 rounded-full border border-line bg-card"
            onPointerDown={pointerDown("resize")}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-40 flex-1 items-center gap-2 text-sm text-muted">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <Button variant="secondary" onClick={() => setRotation((r) => (r + 90) % 360)}>
          Rotate
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={exportCrop} disabled={!ready}>
          Use this crop
        </Button>
      </div>
      <p className="text-xs text-muted">Drag the photo to move it. Drag the frame to choose the question or diagram. Drag the corner to resize.</p>
    </div>
  );
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  pan: { x: number; y: number },
  zoom: number,
  rotation: number,
) {
  ctx.fillStyle = "#0e2a4a";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2 + pan.x, h / 2 + pan.y);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(zoom, zoom);
  const fit = Math.min(w / img.width, h / img.height);
  const dw = img.width * fit;
  const dh = img.height * fit;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}
