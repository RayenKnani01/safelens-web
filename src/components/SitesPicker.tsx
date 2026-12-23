import { useMemo, useState } from "react";
import type { Site } from "../lib/sites";

/** Choix des sites d'un employé, limité au maximum fixé par l'administrateur. */
export function SitesPicker({ name, sites, value, max, onSave, onClose }: {
  name: string; sites: Site[]; value: string[]; max: number; onSave: (ids: string[]) => Promise<void>; onClose: () => void;
}) {
  const [ids, setIds] = useState(value);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const full = ids.length >= max;
  // Les sites déjà choisis restent en haut, dans l'ordre d'ouverture (la liste ne saute pas au clic).
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return [...sites]
      .sort((a, b) => Number(value.includes(b.id)) - Number(value.includes(a.id)))
      .filter((s) => !k || [s.name, s.code, s.location].some((t) => t?.toLowerCase().includes(k)));
  }, [sites, q, value]);
  const toggle = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const save = async () => { setBusy(true); try { await onSave(ids); } finally { setBusy(false); } };

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card modal sites-picker" role="dialog" aria-modal="true" aria-label={`Sites de ${name}`} onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h2>Sites de {name}</h2>
          <span className={`pill ${ids.length > max ? "p-late" : "p-done"}`}>{ids.length} / {max}</span>
        </div>
        <input type="search" placeholder="Chercher un site, un code, une région" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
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
        <div className="row-end">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || ids.length > max} onClick={save}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
