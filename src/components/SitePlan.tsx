import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { imageUrl } from "../lib/blobs";
import { sameSpot } from "../lib/emergencies";
import { MARKER_KINDS, sitesApi, ZONE_KINDS, type MarkerKind, type PlanMarker, type SiteDetail } from "../lib/sites";
import { ConfirmButton } from "./Modal";
import { useToast } from "./Toast";

// Signes dessinés ici, sur une grille de 24.
const SIGNS: Record<MarkerKind, string> = {
  assembly: "M4 4l5 5M9 5.5V9H5.5M20 4l-5 5M15 5.5V9h3.5M4 20l5-5M9 18.5V15H5.5M20 20l-5-5M15 18.5V15h3.5",
  exit: "M5 20V4h8v16M4 20h16M13 12h7M17 9l3 3-3 3",
  extinguisher: "M9 21h6V11a3 3 0 0 0-6 0ZM12 8V5M12 5h5M12 5L8 7M10 14h4",
  first_aid: "M12 5v14M5 12h14",
  shower: "M6 9a6 6 0 0 1 12 0ZM8 13v2M12 13v2M16 13v2M10 18v2M14 18v2",
  stop: "M8.5 4h7L20 8.5v7L15.5 20h-7L4 15.5v-7ZM8.5 12h7",
};
export function MarkerSign({ kind, barred = false }: { kind: MarkerKind; barred?: boolean }) {
  if (barred) return <span className="sign red" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></span>;
  return (
    <span className={`sign ${MARKER_KINDS[kind].tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={kind === "first_aid" ? 4 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={SIGNS[kind]} /></svg>
    </span>
  );
}
const markerName = (m: PlanMarker) => m.label || MARKER_KINDS[m.kind].label;

function usePlan(url: string | undefined) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    setSrc(""); setFailed(false);
    if (url) imageUrl(url).then((u) => { if (on) setSrc(u); }).catch(() => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [url]);
  return { src, failed };
}
const spot = (p: { x: number; y: number }): CSSProperties => ({ left: `${p.x * 100}%`, top: `${p.y * 100}%` });

/** Entier à l'écran sans se déformer, même en hauteur. */
const frame = ({ width, height }: { width: number; height: number }): CSSProperties => ({ aspectRatio: `${width} / ${height}`, width: `min(100%, ${((78 * width) / height).toFixed(1)}vh)` });

/** Plan à regarder : les zones par leur nom, les secours par leur signe. */
export function PlanView({ site, highlight, avoid = [], only }: { site: SiteDetail; highlight?: MarkerKind; avoid?: { x: number; y: number }[]; only?: MarkerKind[] }) {
  const { src, failed } = usePlan(site.plan?.url);
  if (!site.plan) return null;
  const kinds = (Object.keys(MARKER_KINDS) as MarkerKind[]).filter((k) => (!only || only.includes(k)) && site.markers.some((m) => m.kind === k));
  const barred = (m: PlanMarker) => m.kind === "exit" && avoid.some((a) => sameSpot(a, m));
  return (
    <div className="stack tight">
      <div className="plan" style={frame(site.plan)}>
        {src ? <img src={src} alt={`Plan de ${site.name}`} /> : <p className="muted">{failed ? "Plan indisponible" : "Chargement du plan…"}</p>}
        {src && !only && site.zones.filter((z) => z.x !== null).map((z) => <span key={z.id} className="plan-zone" style={spot(z as { x: number; y: number })}>{z.name}</span>)}
        {src && site.markers.map((m, i) => kinds.includes(m.kind) && <span key={i} className={`plan-mark ${barred(m) ? "barred" : highlight === m.kind ? "pulse" : ""}`} style={spot(m)} title={markerName(m)}><MarkerSign kind={m.kind} barred={barred(m)} />{m.label && <em>{m.label}</em>}</span>)}
      </div>
      {kinds.length > 0 && <div className="plan-legend">{kinds.map((k) => <span key={k}><MarkerSign kind={k} />{MARKER_KINDS[k].label}</span>)}</div>}
    </div>
  );
}

export const exitsOf = (site: SiteDetail | null) => (site?.plan ? site.markers.filter((m) => m.kind === "exit") : []);

/** Barrer les issues trop proches du danger. Toutes sont ouvertes au départ ; il en reste toujours une. */
export function ExitPicker({ site, avoid, onChange }: { site: SiteDetail; avoid: { x: number; y: number }[]; onChange: (l: { x: number; y: number }[]) => void }) {
  const exits = exitsOf(site);
  return (
    <div className="stack tight">
      <div className="exits" role="group" aria-label="Issues à éviter">
        {exits.map((m, i) => {
          const off = avoid.some((a) => sameSpot(a, m));
          return (
            <button type="button" key={i} className={`exit ${off ? "off" : ""}`} aria-pressed={off} title={!off && avoid.length >= exits.length - 1 ? "Il faut laisser au moins une issue" : undefined} disabled={!off && avoid.length >= exits.length - 1} onClick={() => onChange(off ? avoid.filter((a) => !sameSpot(a, m)) : [...avoid, m])}>
              <MarkerSign kind="exit" barred={off} /><span>{m.label || `Issue ${i + 1}`}</span><small>{off ? "À éviter" : "Ouverte"}</small>
            </button>
          );
        })}
      </div>
      <PlanView site={site} avoid={avoid} only={["exit", "assembly"]} highlight="exit" />
    </div>
  );
}

const MAX_SIDE = 3000;
/** Réduit un grand plan, et enlève les informations cachées du fichier. */
async function prepare(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error(file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "Un PDF ne peut pas servir de plan. Ouvrez-le, puis enregistrez la page en image (JPEG ou PNG)." : "Cette image ne s'ouvre pas. Choisissez un fichier JPEG, PNG ou WebP.");
  });
  try {
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // plan transparent
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = (type: string, q?: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
    // Un dessin au trait reste net en PNG ; une photo aérienne y serait énorme.
    const png = await blob("image/png");
    if (png && png.size < 4 * 1024 * 1024) return png;
    const jpg = await blob("image/jpeg", 0.88);
    if (!jpg) throw new Error("Cette image n'a pas pu être préparée.");
    return jpg;
  } finally { img.close(); }
}

export function PlanUpload({ site, label, className = "btn primary", onDone }: { site: SiteDetail; label: string; className?: string; onDone: (s: SiteDetail) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true); setError("");
    try { onDone(await sitesApi.setPlan(site.id, await prepare(file))); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <input ref={input} type="file" accept="image/*,.pdf" hidden onChange={pick} aria-label={label} />
      <button type="button" className={className} disabled={busy} onClick={() => input.current?.click()}>{busy ? "Envoi du plan…" : label}</button>
      {error && <div className="alert" role="alert">{error}</div>}
    </>
  );
}

type Item = { key: string; x: number; y: number; zone?: string; kind?: MarkerKind; label: string };
const itemsOf = (s: SiteDetail): Item[] => [
  ...s.zones.filter((z) => z.x !== null && z.y !== null).map((z) => ({ key: `z-${z.id}`, x: z.x!, y: z.y!, zone: z.id, label: z.name })),
  ...s.markers.map((m, i) => ({ key: `m-${i}`, x: m.x, y: m.y, kind: m.kind, label: m.label })),
];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const round = (v: number) => Math.round(clamp(v) * 10_000) / 10_000;

/** Poser les zones et les secours : choisir à droite, cliquer sur le plan ; glisser pour déplacer ; flèches au clavier. */
export function PlanEditor({ site, onClose, onSaved }: { site: SiteDetail; onClose: () => void; onSaved: (s: SiteDetail) => void }) {
  const toast = useToast();
  const { src } = usePlan(site.plan?.url);
  const box = useRef<HTMLDivElement>(null);
  const next = useRef(0);
  const drag = useRef<{ key: string; id: number; dx: number; dy: number } | null>(null);
  const [items, setItems] = useState<Item[]>(() => itemsOf(site));
  const [tool, setTool] = useState<{ zone?: string; kind?: MarkerKind } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (fn: (l: Item[]) => Item[]) => { setItems(fn); setDirty(true); };
  const zoneName = (id: string) => site.zones.find((z) => z.id === id)?.name ?? "Zone";
  const at = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const place = (e: PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && !(e.target instanceof HTMLImageElement)) return;
    if (!tool) return setSelected(null);
    const p = at(e), key = tool.zone ? `z-${tool.zone}` : `n-${++next.current}`;
    change((l) => [...l.filter((i) => i.key !== key), { key, x: round(p.x), y: round(p.y), zone: tool.zone, kind: tool.kind, label: tool.zone ? zoneName(tool.zone) : "" }]);
    setSelected(key);
    // Une zone n'a qu'une place ; un extincteur, on en pose souvent plusieurs de suite.
    if (tool.zone) setTool(null);
  };
  const grab = (i: Item) => (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e);
    drag.current = { key: i.key, id: e.pointerId, dx: i.x - p.x, dy: i.y - p.y }; // garde le point où l'on a saisi
    setSelected(i.key); setTool(null);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = at(e);
    change((l) => l.map((i) => (i.key === d.key ? { ...i, x: round(p.x + d.dx), y: round(p.y + d.dy) } : i)));
  };
  const drop = (e: PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  const remove = (key: string) => { change((l) => l.filter((i) => i.key !== key)); setSelected(null); };
  const keys = (i: Item) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.02 : 0.004, d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) { e.preventDefault(); change((l) => l.map((o) => (o.key === i.key ? { ...o, x: round(o.x + d[0]), y: round(o.y + d[1]) } : o))); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(i.key); }
  };
  const save = async () => {
    setBusy(true); setError("");
    try {
      const s = await sitesApi.setLayout(site.id, items.filter((i) => i.zone).map((i) => ({ id: i.zone!, x: i.x, y: i.y })), items.filter((i) => i.kind).map((i) => ({ kind: i.kind!, label: i.label.trim(), x: i.x, y: i.y })));
      setDirty(false);
      toast("Plan enregistré", site.name);
      onSaved(s);
    } catch (x) { setError((x as Error).message); setBusy(false); }
  };

  const waiting = site.zones.filter((z) => !items.some((i) => i.zone === z.id));
  const current = items.find((i) => i.key === selected);
  const tile = (on: boolean, pick: () => void, body: ReactNode, key: string) => <button type="button" key={key} className={`tool ${on ? "on" : ""}`} aria-pressed={on} onClick={pick}>{body}</button>;

  return (
    <div className="plan-editor">
      <div ref={box} className={`plan editing ${tool ? "placing" : ""}`} style={frame(site.plan!)} onPointerDown={place} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>
        {src ? <img src={src} alt={`Plan de ${site.name}`} draggable={false} /> : <p className="muted">Chargement du plan…</p>}
        {src && items.map((i) => (
          <button type="button" key={i.key} className={`${i.zone ? "plan-zone" : "plan-mark"} ${i.key === selected ? "selected" : ""}`} style={spot(i)} onPointerDown={grab(i)} onKeyDown={keys(i)} onFocus={() => setSelected(i.key)}
            aria-label={`${i.zone ? i.label : i.label || MARKER_KINDS[i.kind!].label}, flèches pour déplacer, Suppr pour enlever`}>
            {i.kind ? <><MarkerSign kind={i.kind} />{i.label && <em>{i.label}</em>}</> : i.label}
          </button>
        ))}
      </div>
      <div className="stack plan-tools">
        <p className="muted small" role="status">{tool ? <><strong>{tool.zone ? zoneName(tool.zone) : MARKER_KINDS[tool.kind!].label}</strong> : cliquez à sa place sur le plan.</> : "Choisissez un élément, puis cliquez sur le plan. Glissez pour déplacer."}</p>
        {current && (
          <div className="notice stack tight">
            <strong>{current.zone ? current.label : MARKER_KINDS[current.kind!].label}</strong>
            {current.kind && <label>Nom sur le plan (facultatif)<input value={current.label} maxLength={60} placeholder={current.kind === "assembly" ? "Parking nord" : ""} onChange={(e) => { const label = e.target.value; change((l) => l.map((i) => (i.key === current.key ? { ...i, label } : i))); }} /></label>}
            <button type="button" className="btn outline small" onClick={() => remove(current.key)}>Enlever du plan</button>
          </div>
        )}
        <div><h3>Zones</h3>{waiting.length ? <div className="tools">{waiting.map((z) => tile(tool?.zone === z.id, () => { setTool({ zone: z.id }); setSelected(null); }, <>{z.name} <small className="muted">{ZONE_KINDS[z.kind]}</small></>, z.id))}</div> : <p className="muted small">{site.zones.length ? "Toutes les zones sont sur le plan." : "Ajoutez d'abord des zones au site."}</p>}</div>
        <div><h3>Secours</h3><div className="tools">{(Object.keys(MARKER_KINDS) as MarkerKind[]).map((k) => tile(tool?.kind === k, () => { setTool(tool?.kind === k ? null : { kind: k }); setSelected(null); }, <><MarkerSign kind={k} />{MARKER_KINDS[k].label}</>, k))}</div></div>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          {dirty ? <ConfirmButton label="Abandonner" confirm="Perdre les changements ?" className="btn ghost" onConfirm={onClose} /> : <button type="button" className="btn ghost" onClick={onClose}>Fermer</button>}
          <button type="button" className="btn primary" disabled={!dirty || busy} onClick={save}>{busy ? "Envoi…" : "Enregistrer"}</button>
        </div>
      </div>
    </div>
  );
}
