import { useToast } from "../components/Toast";
import { useLive } from "../lib/live";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { SeverityBadge, StatusBadge } from "../components/Badges";
import { AiAnalysis } from "../components/AiAnalysis";
import { ActionsPanel } from "../components/ActionsPanel";
import { downloadIncidentPdf } from "../lib/actions";
import { MediaGallery } from "../components/MediaGallery";
import {
  ACTION_LABELS, formatDate, incidentsApi, STATUS_LABELS, TYPE_LABELS,
  type Incident, type IncidentStatus,
} from "../lib/incidents";
import { whereOf, sitesApi, type Site } from "../lib/sites";
import { HAZARD_LABELS, HAZARDS, num } from "../lib/weather";
import { LevelPill } from "../components/Weather";

/** Tunisie (avec ses champs offshore du golfe de Gabès). */
const inTunisia = (p: { lat: number; lng: number }) => p.lat >= 30 && p.lat <= 37.6 && p.lng >= 7.4 && p.lng <= 12.5;

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function IncidentDetailPage() {
  const { id = "" } = useParams();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ to: IncidentStatus; commentRequired: boolean } | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [sites, setSites] = useState<Site[]>([]);

  useEffect(() => { sitesApi.all().then(setSites).catch(() => undefined); }, []);

  useEffect(() => {
    setIncident(null);
    setError("");
    incidentsApi.get(id).then(setIncident).catch((e) => setError(e.message));
  }, [id]);

  const refresh = useCallback(() => { incidentsApi.get(id).then(setIncident).catch(() => undefined); }, [id]);
  useLive(["incidents"], refresh);

  const toast = useToast();
  const run = async (to: IncidentStatus, text?: string) => {
    setBusy(true);
    setError("");
    try {
      const done = await incidentsApi.transition(id, to, text);
      setIncident(done);
      toast("C’est fait", `${done.reference} : ${STATUS_LABELS[done.status]}`);
      setPending(null);
      setComment("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  };

  const setZone = async (zoneId: string) => {
    setBusy(true);
    setError("");
    try {
      const done = await incidentsApi.setZone(id, zoneId);
      setIncident(done);
      toast(done.zoneName ? "Zone enregistrée" : "Zone enlevée", done.zoneName ?? done.reference);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  };

  if (error && !incident) {
    return (
      <div className="page">
        <Link to="/incidents" className="back">← Incidents</Link>
        <div className="alert" role="alert">{error}</div>
      </div>
    );
  }
  if (!incident) return <div className="page muted">Chargement…</div>;

  const i = incident;
  const zones = [...(sites.find((s) => s.id === i.siteId)?.zones ?? [])];
  // Une zone retirée depuis reste affichée tant que l'incident la porte.
  if (i.zoneId && !zones.some((z) => z.id === i.zoneId)) zones.push({ id: i.zoneId, name: `${i.zoneName ?? "Zone"} (retirée)`, kind: "other" });
  return (
    <div className="page">
      <Link to="/incidents" className="back">← Incidents</Link>

      <div className="detail-head">
        <div>
          <div className="ref">{i.reference}</div>
          <h1>{i.title}</h1>
          <div className="chips">
            <StatusBadge status={i.status} />
            <SeverityBadge severity={i.severity} />
            <span className="chip">{TYPE_LABELS[i.type]}</span>
          </div>
        </div>
        <div className="actions">
          <button className="btn outline" onClick={() => downloadIncidentPdf(i.id, i.reference).catch((e) => setError(e.message))}>
            Fiche PDF
          </button>
            {i.allowedTransitions.map((t) => (
              <button key={t.to} disabled={busy}
                className={`btn ${t.to === "returned" || (t.to === "actions_in_progress" && i.status === "verification") ? "outline" : "primary"}`}
                onClick={() => (t.commentRequired ? setPending(t) : run(t.to))}>
                {t.to === "actions_in_progress" && i.status === "verification" ? "Rouvrir les actions" : ACTION_LABELS[t.to] ?? STATUS_LABELS[t.to]}
              </button>
            ))}
        </div>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      {pending && (
        <form className="card comment-box" onSubmit={(e) => { e.preventDefault(); run(pending.to, comment); }}>
          <label>
            Commentaire pour le déclarant (obligatoire)
            <textarea rows={3} value={comment} autoFocus onChange={(e) => setComment(e.target.value)}
              placeholder="Ex. : ajouter une photo de la zone et l'heure exacte." />
          </label>
          <div className="row-end">
            <button type="button" className="btn ghost" onClick={() => { setPending(null); setComment(""); }}>Annuler</button>
            <button className="btn primary" disabled={busy || !comment.trim()}>Confirmer</button>
          </div>
        </form>
      )}

      <div className="detail-grid">
        <section className="card">
          <h2>Description</h2>
          <p className="prewrap">{i.description || <span className="muted">Aucune description.</span>}</p>
          <dl className="facts">
            <dt>Date de l'incident</dt><dd>{formatDate(i.occurredAt)}</dd>
            <dt>Déclarant</dt><dd>{i.reporter?.fullName ?? "—"}</dd>
            <dt>Site</dt><dd>{i.siteId ? <Link to={`/sites/${i.siteId}`}>{i.siteName ?? "Site"}</Link> : "—"}</dd>
            {i.canSetZone && zones.length > 0 && <>
              <dt><label htmlFor="zone">Zone</label></dt>
              <dd><select id="zone" className="inline-select" value={i.zoneId ?? ""} disabled={busy} onChange={(e) => setZone(e.target.value)}>
                <option value="">À préciser</option>
                {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
              </select></dd>
            </>}
            <dt>Lieu</dt><dd>{(i.canSetZone && zones.length > 0 ? i.place : whereOf(i)) || "—"}</dd>
            {i.weather && <>
              <dt>Météo à ce moment</dt>
              <dd>{num(i.weather.temp)} °C, {i.weather.humidity} % d'humidité, rafales de {Math.round(i.weather.gust)} km/h
                {HAZARDS.map((z) => ({ z, l: z === "heat" ? i.weather!.heat : z === "wind" ? i.weather!.windLevel : i.weather!.sand })).filter((x) => x.l >= 2).map((x) => <LevelPill key={x.z} level={x.l}>{HAZARD_LABELS[x.z]}</LevelPill>)}</dd>
            </>}
            {i.evacuation && ["counting", "started", "cancelled"].includes(i.evacuation.status) && <>
              <dt>Évacuation automatique</dt>
              <dd>{i.evacuation.status === "started" ? <>Lancée{i.evacuation.emergencyId && <> · <Link to={`/emergencies/${i.evacuation.emergencyId}`}>voir l'appel</Link></>}</>
                : i.evacuation.status === "cancelled" ? "Annulée par le déclarant" : "Départ dans quelques secondes"}</dd>
            </>}
            <dt>Position GPS</dt>
            <dd>
              {i.location ? (
                <a href={`https://www.openstreetmap.org/?mlat=${i.location.lat}&mlon=${i.location.lng}#map=16/${i.location.lat}/${i.location.lng}`}
                  target="_blank" rel="noreferrer">
                  {i.location.lat.toFixed(4)}, {i.location.lng.toFixed(4)} ↗
                </a>
              ) : "—"}
              {i.location && (() => {
                const loc = i.location;
                if (!inTunisia(loc)) {
                  return <div className="gps-warning">Hors de Tunisie : position non fiable (GPS simulé de l’émulateur ?)</div>;
                }
                const site = sites.find((s) => s.id === i.siteId);
                if (site?.lat == null || site.lng == null) return null;
                const km = distanceKm(loc, { lat: site.lat, lng: site.lng });
                return km > 30
                  ? <div className="gps-warning">À {Math.round(km)} km du site déclaré</div>
                  : <div className="muted small">À {km < 1 ? "moins d’1" : Math.round(km)} km du site</div>;
              })()}
            </dd>
          </dl>
        </section>

        <AiAnalysis incident={i} />

        {i.status !== "draft" && <ActionsPanel incident={i} onChange={refresh} />}

        <section className="card">
          <h2>Photos et note vocale</h2>
          <MediaGallery incidentId={i.id} media={i.media ?? []} onRefresh={refresh} />
        </section>

        <section className="card">
          <h2>Historique</h2>
          <ol className="timeline">
            {[...i.history].reverse().map((h, n) => (
              <li key={n}>
                <div className="tl-head">
                  <StatusBadge status={h.to} />
                  <span className="muted small">{formatDate(h.at)}</span>
                </div>
                <div className="small">par {h.by?.fullName ?? "—"}</div>
                {h.comment && <blockquote>{h.comment}</blockquote>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
