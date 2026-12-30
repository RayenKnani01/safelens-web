import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useState, type FormEvent } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { SITE_KIND_LABELS, sitesApi, type ClosingCheck, type SiteDetail, type SiteKind } from "../lib/sites";
import { useSend } from "./FormDialogs";
import { Modal } from "./Modal";

const PIN = L.divIcon({ className: "site-pin", iconSize: [30, 30], iconAnchor: [15, 15], html: '<span class="pin" style="--c:#FF6B1A;width:30px;height:30px"></span>' });
const number = (t: string) => (t.trim() === "" ? NaN : Number(t.replace(",", ".")));

function Clicks({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}
/** La carte suit une position écrite à la main ; pas un clic, qui est déjà à l'écran. */
function Follow({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => { if (!map.getBounds().contains([lat, lng])) map.setView([lat, lng], Math.max(map.getZoom(), 9)); }, [map, lat, lng]);
  return null;
}

/** Ajouter ou modifier un site ; la position se choisit sur la carte. */
export function SiteFormDialog({ site, onClose, onDone }: { site?: SiteDetail; onClose: () => void; onDone: (s: SiteDetail) => void }) {
  const [f, setF] = useState({
    name: site?.name ?? "", code: site?.code ?? "", kind: site?.kind ?? ("field" as SiteKind), location: site?.location ?? "", operator: site?.operator ?? "",
    lat: site?.lat != null ? String(site.lat) : "", lng: site?.lng != null ? String(site.lng) : "",
  });
  const { busy, error, send } = useSend(onDone);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const lat = number(f.lat), lng = number(f.lng), placed = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const moved = placed && (lat !== site?.lat || lng !== site?.lng);
  const missing = [f.name.trim().length < 3 && "le nom", !placed && "la position"].filter(Boolean);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const base = { name: f.name, code: f.code, kind: f.kind, location: f.location, operator: f.operator };
    void send(() => (site ? sitesApi.update(site.id, { ...base, ...(moved || site.approximate ? { lat, lng } : {}) }) : sitesApi.create({ ...base, lat, lng })));
  };
  return (
    <Modal title={site ? `Modifier ${site.name}` : "Ajouter un site"} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="two-fields">
          <label>Nom<input autoFocus value={f.name} onChange={set("name")} maxLength={80} placeholder="Champ de Laarich" /></label>
          <label>Code (facultatif)<input value={f.code} onChange={set("code")} maxLength={6} placeholder="LAR" /></label>
        </div>
        <div className="half-fields">
          <label>Type<select value={f.kind} onChange={set("kind")}>{Object.entries(SITE_KIND_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Région (facultatif)<input value={f.location} onChange={set("location")} maxLength={80} placeholder="Tataouine" /></label>
        </div>
        <label>Opérateur (facultatif)<input value={f.operator} onChange={set("operator")} maxLength={80} placeholder="SITEP" /></label>
        <div className="stack tight">
          <strong className="small">Position : cliquez sur la carte, ou glissez le repère</strong>
          <MapContainer className="pick-map" center={placed ? [lat, lng] : [34, 9.6]} zoom={placed ? 10 : 6} minZoom={5} maxBounds={[[29.5, 6.5], [38.5, 13.6]]}>
            <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
            <Clicks onPick={(a, b) => setF({ ...f, lat: a.toFixed(5), lng: b.toFixed(5) })} />
            {placed && <Follow lat={lat} lng={lng} />}
            {placed && <Marker position={[lat, lng]} icon={PIN} draggable eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); setF({ ...f, lat: p.lat.toFixed(5), lng: p.lng.toFixed(5) }); } }} />}
          </MapContainer>
          <div className="half-fields">
            <label>Latitude<input inputMode="decimal" value={f.lat} onChange={set("lat")} placeholder="31.42000" /></label>
            <label>Longitude<input inputMode="decimal" value={f.lng} onChange={set("lng")} placeholder="9.31000" /></label>
          </div>
          {site?.approximate && <p className="muted small">La position actuelle est approximative. En enregistrant, vous confirmez celle du repère : elle sert à la météo et à proposer le site le plus proche.</p>}
        </div>
        {error && <div className="alert" role="alert">{error}</div>}
        {missing.length > 0 && <p className="muted small">Il manque : {missing.join(" et ")}.</p>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || missing.length > 0}>{busy ? "Envoi…" : site ? "Enregistrer" : "Ajouter le site"}</button>
        </div>
      </form>
    </Modal>
  );
}

const some = (n: number, one: string, many: string) => (n ? `${n} ${n > 1 ? many : one}` : "");

/** Fermer : on montre d'abord ce qui l'empêche, puis ce qui restera à finir. */
export function CloseSiteDialog({ site, onClose, onDone }: { site: SiteDetail; onClose: () => void; onDone: (s: SiteDetail) => void }) {
  const [check, setCheck] = useState<ClosingCheck | null>(null);
  const [failed, setFailed] = useState("");
  const [reason, setReason] = useState("");
  const { busy, error, send } = useSend(onDone);
  useEffect(() => { sitesApi.closing(site.id).then(setCheck).catch((e) => setFailed(e.message)); }, [site.id]);
  const blocked = check && [check.emergency && "Une urgence ou un exercice est en cours.", check.permits > 0 && `${some(check.permits, "permis en cours", "permis en cours")} : terminez-les ou annulez-les.`].filter(Boolean) as string[];
  const left = check && [
    some(check.openIncidents, "incident ouvert, à clôturer", "incidents ouverts, à clôturer"), some(check.openActions, "action corrective en cours", "actions correctives en cours"),
    some(check.inspections, "inspection planifiée", "inspections planifiées"), some(check.schedules, "inspection régulière sera arrêtée", "inspections régulières seront arrêtées"),
    some(check.people, "personne y est affectée : donnez-lui un autre site", "personnes y sont affectées : donnez-leur un autre site"),
  ].filter(Boolean);
  return (
    <Modal title={`Fermer ${site.name}`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(() => sitesApi.close(site.id, reason.trim())); }}>
        <p className="muted">Le site disparaît des choix : plus de nouveau permis, d'inspection ni d'appel d'urgence. Son historique reste, et vous pourrez le rouvrir.</p>
        {failed && <div className="alert" role="alert">{failed}</div>}
        {!check && !failed && <p className="muted">Vérification…</p>}
        {blocked && blocked.length > 0 && <div className="notice bad"><strong>Impossible pour l'instant</strong><ul>{blocked.map((t) => <li key={t}>{t}</li>)}</ul></div>}
        {left && left.length > 0 && <div className="notice"><strong>À savoir</strong><ul>{left.map((t) => <li key={t}>{t}</li>)}</ul></div>}
        {blocked?.length === 0 && <label>Raison<textarea rows={2} autoFocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Champ abandonné, concession rendue…" /></label>}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          {blocked?.length === 0 && <button className="btn outline danger" disabled={busy || reason.trim().length < 3}>{busy ? "Fermeture…" : "Fermer le site"}</button>}
        </div>
      </form>
    </Modal>
  );
}
