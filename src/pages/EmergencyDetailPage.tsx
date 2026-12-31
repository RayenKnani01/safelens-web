import L from "leaflet";
import { useLive } from "../lib/live";
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useState } from "react";
import { MapContainer, Marker, TileLayer, Tooltip } from "react-leaflet";
import { Link, useParams } from "react-router-dom";
import { CloseEmergencyDialog } from "../components/EmergencyDialogs";
import { ExitPicker, exitsOf, PlanView } from "../components/SitePlan";
import { useToast } from "../components/Toast";
import { answeredOf, DANGERS, emergenciesApi, OUTCOMES, PERSON_STATUS, refreshEmergencies, sameSpot, since, spent, STATUS_ORDER, titleOf, type EmergencyDetail, type PersonStatus } from "../lib/emergencies";
import { sitesApi, type SiteDetail } from "../lib/sites";

const EVENTS: Record<string, string> = {
  sos: "a envoyé un SOS", evacuation: "a fait évacuer le site", drill: "a lancé un exercice", safe: "est en sécurité", help: "a besoin d'aide", away: "n'est pas sur le site",
  details: "a précisé le danger", exits: "a changé les issues à prendre", reminder: "Nouvel appel aux personnes sans réponse", resolved: "a terminé l'alerte", false_alarm: "a signalé une fausse alerte", interrupted: "Exercice arrêté : une vraie alerte a commencé",
};
const AUTO = "Évacuation lancée automatiquement après le rapport de";
const eventText = (e: EmergencyDetail["events"][number]) =>
  e.event === "auto" ? `${AUTO} ${e.by?.fullName}` : e.target ? `${e.by?.fullName} a répondu pour ${e.target.fullName} : ${PERSON_STATUS[e.event as PersonStatus] ?? e.event}`
    : !e.by || e.event === "reminder" ? `${EVENTS[e.event] ?? e.event}${e.by ? ` (${e.by.fullName})` : ""}` : `${e.by.fullName} ${EVENTS[e.event] ?? e.event}`;

const pin = (label: string, color: string, pulse = false) =>
  L.divIcon({ className: "site-pin", iconSize: [44, 44], iconAnchor: [22, 22], html: `<span class="pin ${pulse ? "pulse" : ""}" style="--c:${color};width:44px;height:44px;font-size:12px">${label}</span>` });

export function EmergencyDetailPage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const [e, setE] = useState<EmergencyDetail | null>(null);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [changing, setChanging] = useState(false);
  /** Issues barrées à l'écran, pas encore envoyées ; null : rien de changé. */
  const [avoid, setAvoid] = useState<{ x: number; y: number }[] | null>(null);
  const active = e?.active ?? true;
  const siteId = e?.siteId;
  const [site, setSite] = useState<SiteDetail | null>(null);
  useEffect(() => { if (siteId) sitesApi.get(siteId).then(setSite).catch(() => undefined); }, [siteId]);

  const load = useCallback(() => emergenciesApi.get(id).then((d) => { setE(d); setStale(false); }).catch((x) => { setStale(true); setError((old) => old || x.message); }), [id]);
  useEffect(() => { load(); if (!active) return; const t = setInterval(load, 5000); return () => clearInterval(t); }, [load, active]);
  useLive(["emergencies"], load);

  const run = async (fn: () => Promise<EmergencyDetail>, done?: string) => {
    setBusy(true); setError("");
    try { setE(await fn()); refreshEmergencies(); setChanging(false); setAvoid(null); if (done) toast(done); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };

  if (!e) return <div className="page">{error ? <div className="alert" role="alert">{error}</div> : <p className="muted">Chargement…</p>}</div>;
  const places = [
    ...(e.position ? [{ id: "origin", name: e.startedBy?.fullName ?? "SOS", p: e.position }] : []),
    ...e.people.filter((p) => p.position && p.user.id !== e.startedBy?.id).map((p) => ({ id: p.user.id, name: p.user.fullName, p: p.position!, status: p.status })),
  ] as { id: string; name: string; p: NonNullable<EmergencyDetail["position"]>; status?: PersonStatus }[];
  const total = e.counts.total;

  return (
    <div className="page">
      <Link to="/emergencies" className="back">← Urgence</Link>
      <header className={`emg-head ${e.drill ? "drill" : ""} ${e.active ? "" : "over"}`}>
        <div>
          <p className="emg-type">{titleOf(e)}{e.active ? "" : ` · ${OUTCOMES[e.outcome].toLowerCase()}`}</p>
          <h1>{e.siteName}</h1>
          <p>{[e.type === "sos" ? `${e.startedBy?.fullName} a ${e.active ? "besoin d'aide" : "demandé de l'aide"}` : e.auto ? `Lancée automatiquement après le rapport de ${e.startedBy?.fullName}` : `Lancé par ${e.startedBy?.fullName}`, since(e.startedAt), e.reference].join(" · ")}</p>
          {(e.kind !== "unknown" || e.message) && <p className="emg-danger">{[e.kind !== "unknown" && DANGERS[e.kind], e.message].filter(Boolean).join(" · ")}</p>}
          {e.drill && e.active && <p>Ceci est un exercice.</p>}
        </div>
        {e.can.lead && (
          <div className="actions">
            {e.counts.waiting > 0 && <button className="btn outline" disabled={busy} onClick={() => run(() => emergenciesApi.remind(e.id), "Nouvel appel envoyé")}>Rappeler ({e.counts.waiting} sans réponse)</button>}
            <button className="btn outline" disabled={busy} onClick={() => setClosing(true)}>Terminer</button>
          </div>
        )}
      </header>
      {stale && e.active && <div className="gps-warning" role="status">Serveur injoignable : ces informations peuvent dater.</div>}
      {error && !stale && <div className="alert" role="alert">{error}</div>}

      {e.active && e.mine && (e.mine === "waiting" || changing ? (
        <section className="card emg-ask">
          <h2>Êtes-vous en sécurité ?</h2>
          <div className="actions">
            <button className="btn emg-safe" disabled={busy} onClick={() => run(() => emergenciesApi.answer(e.id, "safe"))}>Je suis en sécurité</button>
            <button className="btn emg-btn" disabled={busy} onClick={() => run(() => emergenciesApi.answer(e.id, "help"))}>J'ai besoin d'aide</button>
            <button className="btn outline" disabled={busy} onClick={() => run(() => emergenciesApi.answer(e.id, "away"))}>Je ne suis pas sur le site</button>
          </div>
        </section>
      ) : <p className="small">Votre réponse : <strong>{PERSON_STATUS[e.mine]}</strong>. <button className="link" onClick={() => setChanging(true)}>Changer</button></p>)}

      <section className="card">
        <h2>{e.completeAfter !== null ? `Tout le monde a répondu en ${spent(e.completeAfter)}` : `${answeredOf(e)} sur ${total} ont répondu`}</h2>
        <div className="emg-bar" aria-hidden="true">{STATUS_ORDER.map((s) => e.counts[s] > 0 && <i key={s} className={`st-${s}`} style={{ flex: e.counts[s] }} />)}</div>
        <div className="emg-counts">{STATUS_ORDER.map((s) => <div key={s} className={`st-${s} ${e.counts[s] ? "" : "zero"}`}><strong>{e.counts[s]}</strong><span>{PERSON_STATUS[s]}</span></div>)}</div>
      </section>

      <div className="emg-grid">
        <section className="card table-wrap">
          {total === 0 ? <div className="empty">Personne n'est affecté à ce site : l'appel est vide. L'administrateur affecte les sites dans « Utilisateurs ».</div> : (
            <table>
              <thead><tr><th>Personne</th><th>État</th>{e.can.lead && <th>Répondre pour elle</th>}</tr></thead>
              <tbody>
                {e.people.map((p) => (
                  <tr key={p.user.id}>
                    <td><strong>{p.user.fullName}</strong>{e.active && p.status === "waiting" && p.reachable === false && <div className="emg-warn small">Son téléphone ne sonne pas si DerrickSafe est fermé : appelez-le.</div>}</td>
                    <td><span className={`emg-pill st-${p.status}`}>{PERSON_STATUS[p.status]}</span><div className="muted small">{[p.at && since(p.at), p.by && p.by.id !== p.user.id && `par ${p.by.fullName}`, p.note].filter(Boolean).join(" · ")}</div></td>
                    {e.can.lead && (
                      <td><select aria-label={`Réponse pour ${p.user.fullName}`} value="" disabled={busy} onChange={(x) => run(() => emergenciesApi.answerFor(e.id, p.user.id, x.target.value as PersonStatus))}>
                        <option value="" disabled>Je l'ai vu ou joint</option><option value="safe">En sécurité</option><option value="help">Besoin d'aide</option><option value="away">Pas sur le site</option>
                      </select></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <div className="stack">
          {places.length > 0 && (
            <section className="card">
              <MapContainer className="emg-map" center={[places[0].p.lat, places[0].p.lng]} zoom={14} scrollWheelZoom={false}>
                <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
                {places.map((x) => <Marker key={x.id} position={[x.p.lat, x.p.lng]} icon={x.status && x.status !== "help" ? pin("✓", "#0e9f80") : pin("SOS", "#D92D45", e.active)}><Tooltip direction="top" offset={[0, -22]}>{x.name}</Tooltip></Marker>)}
              </MapContainer>
              {e.position && <p className="small muted">SOS à {e.position.lat.toFixed(5)}, {e.position.lng.toFixed(5)}{e.position.accuracy ? ` (à ${Math.round(e.position.accuracy)} m près)` : ""}, {since(e.position.at)}</p>}
            </section>
          )}
          {(e.assemblyPoint || e.emergencyPhone) && (
            <section className="card"><dl className="facts">{e.assemblyPoint && <><dt>Rassemblement</dt><dd><strong>{e.assemblyPoint}</strong></dd></>}{e.emergencyPhone && <><dt>Poste d'urgence</dt><dd><a href={`tel:${e.emergencyPhone.replace(/[^\d+]/g, "")}`}><strong>{e.emergencyPhone}</strong></a></dd></>}</dl></section>
          )}
          {site?.plan && (e.active && e.evacuate && e.can.lead && exitsOf(site).length > 1 ? (
            <section className="card stack tight">
              <h2>Issues à prendre</h2>
              <p className="muted small">Cliquez sur une issue trop proche du danger, puis prévenez tout le monde : l'alarme sonne de nouveau chez ceux qui n'ont pas répondu.</p>
              <ExitPicker site={site} avoid={avoid ?? e.avoid} onChange={setAvoid} />
              {avoid && !(avoid.length === e.avoid.length && avoid.every((a) => e.avoid.some((b) => sameSpot(a, b)))) && (
                <div className="row-end"><button className="btn ghost" onClick={() => setAvoid(null)}>Annuler</button><button className="btn primary" disabled={busy} onClick={() => run(() => emergenciesApi.exits(e.id, avoid), "Tout le site est prévenu")}>Prévenir tout le monde</button></div>
              )}
            </section>
          ) : <section className="card stack tight"><h2>Plan du site</h2><PlanView site={site} avoid={e.avoid} highlight={e.active ? (e.evacuate ? "exit" : "assembly") : undefined} /></section>)}
          {!e.active && e.comment && <section className="card"><h2>Bilan</h2><p className="prewrap">{e.comment}</p><p className="muted small">{e.closedBy?.fullName}</p></section>}
          <section className="card">
            <h2>Déroulement</h2>
            <ul className="timeline">{[...e.events].reverse().map((x, i) => <li key={e.events.length - i}><div className="small muted">{new Date(x.at).toLocaleTimeString("fr-FR")}</div>{eventText(x)}{x.comment && <div className="muted small">{x.comment}</div>}</li>)}</ul>
          </section>
        </div>
      </div>
      {closing && <CloseEmergencyDialog emergency={e} onClose={() => setClosing(false)} onDone={(d) => { setE(d); setClosing(false); toast(d.drill ? "Exercice terminé" : "Alerte terminée", d.siteName ?? ""); }} />}
    </div>
  );
}
