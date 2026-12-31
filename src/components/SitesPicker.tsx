import { useMemo, useState, type ReactNode } from "react";
import type { Site } from "../lib/sites";

/** Cases à cocher des sites, avec recherche, limitées au maximum fixé par l'administrateur. */
export function SiteChecks({ sites, ids, max, onChange }: { sites: Site[]; ids: string[]; max: number; onChange: (ids: string[]) => void }) {
  const [first] = useState(ids);
  const [q, setQ] = useState("");
  const full = ids.length >= max;
  // Les sites déjà choisis restent en haut, dans l'ordre d'ouverture (la liste ne saute pas au clic).
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return [...sites]
      .sort((a, b) => Number(first.includes(b.id)) - Number(first.includes(a.id)))
      .filter((s) => !k || [s.name, s.code, s.location].some((t) => t?.toLowerCase().includes(k)));
  }, [sites, q, first]);
  const toggle = (id: string) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

  return (
    <>
      <input type="search" aria-label="Chercher un site" placeholder="Chercher un site, un code, une région" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="site-checks">
        {shown.map((s) => {
          const on = ids.includes(s.id);
          return (
            <label key={s.id} className={`site-check ${on ? "on" : ""}`}>
              <input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(s.id)} />
              <span>{s.name}</span><small className="muted">{s.location ?? ""}</small>
            </label>
          );
        })}
        {shown.length === 0 && <p className="muted">Aucun site trouvé.</p>}
      </div>
      {full && <p className="small muted">Maximum atteint : décochez un site pour en choisir un autre.</p>}
    </>
  );
}

/** Fenêtre « Sites de … » pour un compte existant. */
export function SitesPicker({ name, sites, value, max, note, onSave, onClose }: {
  name: string; note?: ReactNode; sites: Site[]; value: string[]; max: number; onSave: (ids: string[]) => Promise<void>; onClose: () => void;
}) {
  const [ids, setIds] = useState(value);
  const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await onSave(ids); } finally { setBusy(false); } };

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card modal sites-picker" role="dialog" aria-modal="true" aria-label={`Sites de ${name}`} onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h2>Sites de {name}</h2>
          <span className={`pill ${ids.length > max ? "p-late" : "p-done"}`}>{ids.length} / {max}</span>
        </div>
        <SiteChecks sites={sites} ids={ids} max={max} onChange={setIds} />
        {note}
        <div className="row-end">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || ids.length > max} onClick={save}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
