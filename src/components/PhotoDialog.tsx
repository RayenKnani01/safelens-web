import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Modal } from "./Modal";

const SIDE = 512;
const MAX_ZOOM = 4;
type View = { zoom: number; x: number; y: number };

/** Carré visible, dans les pixels de l'image, toujours à l'intérieur. */
function frame(img: ImageBitmap, v: View) {
  const side = Math.min(img.width, img.height) / v.zoom;
  const clamp = (c: number, max: number) => Math.min(Math.max(c, side / 2), max - side / 2);
  return { side, x: clamp(v.x, img.width), y: clamp(v.y, img.height) };
}

function draw(canvas: HTMLCanvasElement, img: ImageBitmap, v: View) {
  const c = canvas.getContext("2d")!;
  const { side, x, y } = frame(img, v);
  c.fillStyle = "#fff"; // image transparente
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingQuality = "high";
  c.drawImage(img, x - side / 2, y - side / 2, side, side, 0, 0, canvas.width, canvas.height);
}

/** Cadre une photo dans un cercle, puis rend un JPEG de 512 px. Redessinée, elle ne contient plus ni position GPS ni date. */
export function PhotoDialog({ file, onClose, onSave }: { file: File; onClose: () => void; onSave: (photo: Blob) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    let bitmap: ImageBitmap | undefined;
    createImageBitmap(file, { imageOrientation: "from-image" }).then((b) => {
      if (!on) return b.close();
      bitmap = b;
      setImg(b);
      setView({ zoom: 1, x: b.width / 2, y: b.height / 2 });
    }).catch(() => { if (on) setError("Cette image ne s'ouvre pas. Choisissez une photo JPEG, PNG ou WebP."); });
    return () => { on = false; bitmap?.close(); };
  }, [file]);
  useEffect(() => { if (img && canvas.current) draw(canvas.current, img, view); }, [img, view]);

  /** Déplace la photo d'une part du cadre (0,1 = un dixième). Repart de la position affichée, jamais d'une position hors limites. */
  const move = useCallback((dx: number, dy: number) => setView((v) => {
    if (!img) return v;
    const f = frame(img, v);
    const next = { zoom: v.zoom, x: f.x - dx * f.side, y: f.y - dy * f.side };
    const g = frame(img, next);
    return { zoom: v.zoom, x: g.x, y: g.y };
  }), [img]);

  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const follow = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const w = e.currentTarget.clientWidth;
    move((e.clientX - d.x) / w, (e.clientY - d.y) / w);
    drag.current = { id: d.id, x: e.clientX, y: e.clientY };
  };
  const stop = () => { drag.current = null; };
  const keys = (e: KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] };
    if (!by[e.key]) return;
    e.preventDefault();
    move(...by[e.key]);
  };

  const save = async () => {
    if (!img) return;
    setBusy(true);
    setError("");
    try {
      const out = document.createElement("canvas");
      out.width = out.height = SIDE;
      draw(out, img, view);
      const blob = await new Promise<Blob | null>((ok) => out.toBlob(ok, "image/jpeg", 0.9));
      if (!blob) throw new Error("La photo n'a pas pu être préparée. Essayez-en une autre.");
      await onSave(blob);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  // Hors du formulaire de la page : une fenêtre ne doit pas dépendre de la carte qui l'ouvre.
  return createPortal(
    <Modal title="Photo de profil" onClose={onClose}>
      {img && (
        <div className="photo-frame">
          <canvas ref={canvas} width={SIDE} height={SIDE} tabIndex={0} role="img" aria-label="Photo à cadrer. Déplacez-la avec les flèches."
            onPointerDown={start} onPointerMove={follow} onPointerUp={stop} onPointerCancel={stop} onKeyDown={keys} />
          <p className="muted small">Faites glisser la photo pour la placer.</p>
          <label className="photo-zoom">Zoom
            <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={view.zoom} onChange={(e) => setView((v) => ({ ...v, zoom: Number(e.target.value) }))} />
          </label>
        </div>
      )}
      {!img && !error && <p className="muted">Ouverture de la photo…</p>}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="row-end">
        <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
        <button type="button" className="btn primary" disabled={!img || busy} onClick={save}>{busy ? "Enregistrement…" : "Utiliser cette photo"}</button>
      </div>
    </Modal>,
    document.body,
  );
}
