import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { SeverityBadge, StatusBadge } from "../components/Badges";
import { AiAnalysis } from "../components/AiAnalysis";
import { MediaGallery } from "../components/MediaGallery";
import {
  ACTION_LABELS, formatDate, incidentsApi, STATUS_LABELS, TYPE_LABELS,
  type Incident, type IncidentStatus,
} from "../lib/incidents";

export function IncidentDetailPage() {
  const { id = "" } = useParams();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ to: IncidentStatus; commentRequired: boolean } | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIncident(null);
    setError("");
    incidentsApi.get(id).then(setIncident).catch((e) => setError(e.message));
  }, [id]);

  const refresh = useCallback(() => { incidentsApi.get(id).then(setIncident).catch(() => undefined); }, [id]);

  const run = async (to: IncidentStatus, text?: string) => {
    setBusy(true);
    setError("");
    try {
      setIncident(await incidentsApi.transition(id, to, text));
      setPending(null);
      setComment("");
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
        {i.allowedTransitions.length > 0 && (
          <div className="actions">
            {i.allowedTransitions.map((t) => (
              <button key={t.to} disabled={busy}
                className={`btn ${t.to === "returned" || (t.to === "actions_in_progress" && i.status === "verification") ? "outline" : "primary"}`}
                onClick={() => (t.commentRequired ? setPending(t) : run(t.to))}>
                {t.to === "actions_in_progress" && i.status === "verification" ? "Rouvrir les actions" : ACTION_LABELS[t.to] ?? STATUS_LABELS[t.to]}
              </button>
            ))}
          </div>
        )}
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
            <dt>Site</dt><dd>{i.siteId ? <Link to={`/incidents?siteId=${i.siteId}`}>{i.siteName ?? "Site"}</Link> : "—"}</dd>
            <dt>Lieu</dt><dd>{i.place || "—"}</dd>
            <dt>Position GPS</dt>
            <dd>
              {i.location ? (
                <a href={`https://www.openstreetmap.org/?mlat=${i.location.lat}&mlon=${i.location.lng}#map=16/${i.location.lat}/${i.location.lng}`}
                  target="_blank" rel="noreferrer">
                  {i.location.lat.toFixed(4)}, {i.location.lng.toFixed(4)} ↗
                </a>
              ) : "—"}
            </dd>
          </dl>
        </section>

        <AiAnalysis incident={i} />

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
