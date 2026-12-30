import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { sitesApi, USUAL_ZONES, ZONE_KINDS, type SiteDetail, type SiteOverview, type Zone, type ZoneKind } from "../lib/sites";
import { ConfirmButton } from "./Modal";

/** Zones d'un site : la liste, ses signalements, et l'ajout. */
export function ZonesCard({ o, onChange }: { o: SiteOverview; onChange: (s: SiteDetail) => void }) {
  const { site } = o;
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ZoneKind>("well");
  const [editing, setEditing] = useState<Zone | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<SiteDetail>) => {
    setBusy(true); setError("");
    try { onChange(await fn()); setEditing(null); setName(""); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const add = (e: FormEvent) => { e.preventDefault(); void run(() => (editing ? sitesApi.updateZone(site.id, editing.id, name, kind) : sitesApi.addZone(site.id, name, kind))); };
  const has = new Set(site.zones.map((z) => z.name.toLowerCase()));
  const usual = USUAL_ZONES[site.kind].filter(([n]) => !has.has(n.toLowerCase()));
  const count = new Map(o.byZone.map((z) => [z.zoneId, z]));
  const elsewhere = count.get(null);
  const max = Math.max(1, ...o.byZone.map((z) => z.total));
  // Zones avec signalements d'abord ; une zone retirée depuis reste visible tant qu'elle en a.
  const rows = o.byZone.filter((z) => z.zoneId);

  return (
    <section className="card stack">
      <div className="card-head"><h2>Zones</h2><span className="muted small">Signalements sur 12 mois</span></div>
      {rows.length === 0 ? <p className="muted">Aucune zone. Avec des zones, les signalements et les permis disent exactement où : puits, stockage, atelier…</p> : (
        <ul className="zones">
          {rows.map((z) => {
            const live = site.zones.find((x) => x.id === z.zoneId);
            return (
              <li key={z.zoneId}>
                <div><strong>{z.name}</strong> <span className="muted small">{z.kind && ZONE_KINDS[z.kind] !== z.name ? ZONE_KINDS[z.kind] : ""}{!live && " · retirée"}</span></div>
                <div className="bar" aria-hidden="true"><span className={z.serious ? "v-high" : ""} style={{ width: `${(z.total / max) * 100}%` }} /></div>
                <span className="small nowrap">{z.total ? <Link to={`/incidents?siteId=${site.id}&zoneId=${z.zoneId}`}>{z.total} signalement{z.total > 1 && "s"}{z.open > 0 && ` · ${z.open} ouvert${z.open > 1 ? "s" : ""}`}</Link> : <span className="muted">Aucun</span>}</span>
                {site.can.edit && live && <span className="row-inline tight">
                  <button type="button" className="btn ghost small" onClick={() => { setEditing(live); setName(live.name); setKind(live.kind); }}>Modifier</button>
                  <ConfirmButton label="Retirer" className="btn ghost small" disabled={busy} onConfirm={() => run(() => sitesApi.removeZone(site.id, live.id))} />
                </span>}
              </li>
            );
          })}
        </ul>
      )}
      {!!elsewhere?.total && rows.length > 0 && <p className="muted small">{elsewhere.total} signalement{elsewhere.total > 1 && "s"} sans zone.</p>}
      {site.can.edit && (
        <form className="zone-form" onSubmit={add}>
          <label>{editing ? `Modifier « ${editing.name} »` : "Nouvelle zone"}<input value={name} maxLength={60} placeholder="Puits EB-12" onChange={(e) => setName(e.target.value)} /></label>
          <label>Type<select value={kind} onChange={(e) => setKind(e.target.value as ZoneKind)}>{Object.entries(ZONE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <div className="row-inline tight">
            <button className="btn outline" disabled={busy || name.trim().length < 2}>{editing ? "Enregistrer" : "Ajouter"}</button>
            {editing && <button type="button" className="btn ghost" onClick={() => { setEditing(null); setName(""); }}>Annuler</button>}
          </div>
        </form>
      )}
      {site.can.edit && !editing && usual.length > 0 && site.zones.length < 5 && (
        <div className="row-inline tight"><span className="muted small">Zones courantes :</span>{usual.map(([n, k]) => <button type="button" key={n} className="btn outline small" disabled={busy} onClick={() => run(() => sitesApi.addZone(site.id, n, k))}>+ {n}</button>)}</div>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
    </section>
  );
}

/** Choix facultatif d'une zone, quand le site en a. */
export function ZoneSelect({ zones, value, onChange, all = "Non précisée", label = "Zone (facultatif)" }: {
  zones: { id: string; name: string }[]; value: string; onChange: (id: string) => void; all?: string; label?: string;
}) {
  return <label>{label}<select value={value} onChange={(e) => onChange(e.target.value)}><option value="">{all}</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>;
}
