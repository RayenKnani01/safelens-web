import { useCallback, useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { EvacuateDialog, SiteEmergencyDialog } from "../components/EmergencyDialogs";
import { useToast } from "../components/Toast";
import { ROLE_LABELS } from "../lib/api";
import { answeredOf, emergenciesApi, OUTCOMES, spent, titleOf, type Emergency, type SiteReadiness } from "../lib/emergencies";

function SiteCard({ s, canAct, onEvacuate, onEdit }: { s: SiteReadiness; canAct: boolean; onEvacuate: () => void; onEdit: () => void }) {
  const ringing = s.people.filter((p) => p.reachable).length;
  const all = s.people.length > 0 && ringing === s.people.length;
  return (
    <article className="card emg-site">
      <h3><Link to={`/sites/${s.siteId}`} className="title-link">{s.siteName}</Link></h3>
      <dl className="facts">
        <dt>Rassemblement</dt><dd>{s.assemblyPoint || <span className="emg-warn">À renseigner</span>}</dd>
        <dt>Poste d'urgence</dt><dd>{s.emergencyPhone || <span className="emg-warn">À renseigner</span>}</dd>
        <dt>Appel</dt>
        <dd>{s.people.length === 0 ? <span className="emg-warn">Personne n'est affecté à ce site</span> : (
          <details>
            <summary>{s.people.length} personne{s.people.length > 1 && "s"} · <span className={all ? "" : "emg-warn"}>{all ? "tous les téléphones sonnent" : `alertes activées sur ${ringing} téléphone${ringing > 1 ? "s" : ""}`}</span></summary>
            <ul className="emg-people">
              {s.people.map((p) => <li key={p.user.id}><span>{p.user.fullName} <span className="muted">· {ROLE_LABELS[p.role]}</span></span><span className={`pill ${p.reachable ? "ok" : "p-open"}`}>{p.reachable ? "Alertes activées" : "Non activées"}</span></li>)}
            </ul>
          </details>
        )}</dd>
      </dl>
      {canAct && <div className="row-end"><button className="btn outline small" onClick={onEdit}>Modifier les consignes</button><button className="btn outline small" onClick={onEvacuate}>Exercice ou évacuation</button></div>}
    </article>
  );
}

export function EmergenciesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"sites" | "history">("sites");
  const [sites, setSites] = useState<SiteReadiness[] | null>(null);
  const [history, setHistory] = useState<Emergency[] | null>(null);
  const [query, setQuery] = useState("");
  const [evacuating, setEvacuating] = useState<SiteReadiness | null>(null);
  const [editing, setEditing] = useState<SiteReadiness | null>(null);
  const [error, setError] = useState("");
  const canAct = user?.role !== "viewer";

  const load = useCallback(() => {
    emergenciesApi.sites().then(setSites).catch((e) => setError(e.message));
    emergenciesApi.history().then(setHistory).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  useLive(["emergencies"], load);

  const q = query.trim().toLowerCase();
  // Les sites où des personnes travaillent d'abord : ce sont ceux qu'on alerte.
  const shown = (sites ?? []).filter((s) => !q || s.siteName.toLowerCase().includes(q)).sort((a, b) => Number(b.people.length > 0) - Number(a.people.length > 0));

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Urgence</h1><p className="muted">Prévenir tout un site, puis savoir qui est en sécurité et qui manque. DerrickSafe s'ajoute à l'alarme et au plan d'urgence, il ne les remplace pas.</p></div>
      </div>
      <div className="permit-foot">
        <div className="tabs">
          <button className={`tab ${tab === "sites" ? "active" : ""}`} onClick={() => setTab("sites")}>Sites</button>
          <button className={`tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>Historique{history?.length ? ` (${history.length})` : ""}</button>
        </div>
        {tab === "sites" && <input type="search" aria-label="Chercher un site" placeholder="Chercher un site" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {tab === "sites" ? (sites === null ? !error && <p className="muted">Chargement…</p> : shown.length === 0 ? <div className="card empty">Aucun site.</div> : (
        <div className="grid-cards">{shown.map((s) => <SiteCard key={s.siteId} s={s} canAct={canAct} onEvacuate={() => setEvacuating(s)} onEdit={() => setEditing(s)} />)}</div>
      )) : history === null ? !error && <p className="muted">Chargement…</p> : history.length === 0 ? <div className="card empty">Aucune alerte ni exercice pour l'instant.</div> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Alerte</th><th>Site</th><th>Date</th><th>Lancée par</th><th>Réponses</th><th>Appel complet en</th><th>Fin</th></tr></thead>
            <tbody>
              {history.map((e) => (
                <tr key={e.id} className="clickable" onClick={() => navigate(`/emergencies/${e.id}`)}>
                  <td><Link to={`/emergencies/${e.id}`} onClick={(x) => x.stopPropagation()}><strong>{titleOf(e)}</strong></Link><div className="muted small">{e.reference}</div></td>
                  <td>{e.siteName ?? "—"}</td>
                  <td className="nowrap small">{new Date(e.startedAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td>{e.startedBy?.fullName ?? "—"}</td>
                  <td>{answeredOf(e)} sur {e.counts.total}</td>
                  <td>{e.completeAfter === null ? "Incomplet" : spent(e.completeAfter)}</td>
                  <td><span className={`pill ${e.outcome === "resolved" ? "ok" : "off"}`}>{OUTCOMES[e.outcome]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {evacuating && <EvacuateDialog site={evacuating} onClose={() => setEvacuating(null)} onDone={(e) => navigate(`/emergencies/${e.id}`)} />}
      {editing && <SiteEmergencyDialog site={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); toast("Consignes enregistrées", editing.siteName); load(); }} />}
    </div>
  );
}
