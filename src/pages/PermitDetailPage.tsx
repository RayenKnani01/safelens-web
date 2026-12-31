import { whereOf } from "../lib/sites";
import { useLive } from "../lib/live";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useBlobUrl } from "../components/MediaGallery";
import { TextDialog } from "../components/FormDialogs";
import { ChecksDialog, CloseDialog, ConflictNotice, GasDialog } from "../components/PermitDialogs";
import { RescheduleDialog, WeatherNotice } from "../components/Weather";
import { useToast } from "../components/Toast";
import { formatDate } from "../lib/incidents";
import { PERMIT_EVENTS, PERMIT_STATUS, PERMIT_TYPES, permitsApi, spanOf, timeLeft, type Check, type PermitDetail } from "../lib/permits";

type Dialog = "approve" | "reject" | "cancel" | "suspend" | "resume" | "start" | "handBack" | "close" | "gas" | "move" | null;

function Photo({ url, stage }: { url: string; stage: "before" | "after" }) {
  const { url: src, failed } = useBlobUrl(url);
  const text = stage === "before" ? "Avant" : "Après";
  return <figure>{src ? <a href={src} target="_blank" rel="noreferrer"><img src={src} alt={`Chantier, ${text.toLowerCase()} les travaux`} /></a> : <div className="photo placeholder">{failed ? "Indisponible" : ""}</div>}<figcaption>{text}</figcaption></figure>;
}

function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="check-list">
      {items.map((c) => (
        <li key={c.key} className={c.value}>
          <span className="mark" aria-hidden="true">{c.value === "ok" ? "✓" : c.value === "na" ? "–" : "○"}</span>
          <span>{c.text}{c.comment && <span className="muted small"> · {c.comment}</span>}</span>
          <span className="muted small">{c.value === "ok" ? "Fait" : c.value === "na" ? "Sans objet" : c.critical ? "Obligatoire" : "À confirmer"}</span>
        </li>
      ))}
    </ul>
  );
}

const n = (v: number) => v.toLocaleString("fr-FR");
const LIVE = ["requested", "hse_review", "approved", "active", "suspended", "expired"];

export function PermitDetailPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [p, setP] = useState<PermitDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => { permitsApi.get(id).then((x) => { setP(x); setError(""); }).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { setP(null); load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, [load]);
  useLive(["permits"], load);

  if (!p) return <div className="page"><Link to="/permits" className="back">← Permis de travail</Link>{error ? <div className="alert" role="alert">{error}</div> : <p className="muted">Chargement…</p>}</div>;

  const done = (text: string) => (x: PermitDetail) => { setP(x); setDialog(null); toast(text, x.reference); };
  const close = () => setDialog(null);
  const [label, tone] = PERMIT_STATUS[p.status];
  const clash = p.conflicts.some((c) => c.incompatible);
  const running = LIVE.includes(p.status) && !(p.status === "expired" && !p.overdue);
  const last = p.gasTests[p.gasTests.length - 1];
  const ends = ["closed", "rejected", "cancelled", "expired"].includes(p.status);

  return (
    <div className="page">
      <Link to="/permits" className="back">← Permis de travail</Link>
      <div className="detail-head">
        <div>
          <div className="muted small">{p.reference} · {PERMIT_TYPES[p.type].icon} {PERMIT_TYPES[p.type].label}</div>
          <h1>{p.title}</h1>
          <div className="permit-actions"><span className={`pill ${tone}`}>{label}</span>{running && <span className={`small ${p.overdue ? "late" : "muted"}`}>{timeLeft(p)}</span>}</div>
        </div>
        <div className="permit-actions">
          <button className="btn outline" onClick={() => permitsApi.pdf(p).catch((e) => setError(e.message))}>Fiche à afficher (PDF)</button>
          {ends && (user?.role === "supervisor" || user?.role === "hse_manager") && <button className="btn outline" onClick={() => navigate("/permits", { state: { copy: p } })}>Redemander</button>}
          {p.can.reschedule && <button className="btn outline" onClick={() => setDialog("move")}>Changer les horaires</button>}
          {p.can.cancel && <button className="btn ghost" onClick={() => setDialog("cancel")}>Annuler le permis</button>}
          {p.can.reject && <button className="btn outline danger" onClick={() => setDialog("reject")}>Refuser</button>}
          {p.can.suspend && <button className="btn outline danger" onClick={() => setDialog("suspend")}>Arrêter le travail</button>}
          {p.can.gasTest && <button className="btn outline" onClick={() => setDialog("gas")}>Mesure de gaz</button>}
          {p.can.approve && <button className="btn primary" onClick={() => setDialog("approve")}>Signer</button>}
          {p.can.start && <button className="btn primary" onClick={() => setDialog("start")}>Commencer</button>}
          {p.can.resume && <button className="btn primary" onClick={() => setDialog("resume")}>Autoriser la reprise</button>}
          {p.can.handBack && <button className="btn primary" onClick={() => setDialog("handBack")}>Rendre la zone</button>}
          {p.can.close && <button className="btn primary" onClick={() => setDialog("close")}>Vérifier la zone</button>}
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="stack">
        {p.overdue && <div className="notice bad"><strong>L'heure de fin est dépassée : le travail doit être arrêté.</strong> {p.holder?.fullName} doit mettre la zone en sécurité et la rendre.</div>}
        {p.status === "suspended" && <div className="notice bad"><strong>Travail arrêté.</strong> {p.events.filter((e) => ["suspended", "hand_back_refused"].includes(e.event)).slice(-1)[0]?.comment}</div>}
        <WeatherNotice p={p} onMove={() => setDialog("move")} />
        <ConflictNotice p={p} />
        {p.openIncidents.length > 0 && (
          <div className="notice"><strong>Incidents graves encore ouverts sur ce site</strong>
            <ul>{p.openIncidents.map((i) => <li key={i.id}><Link to={`/incidents/${i.id}`}>{i.reference}</Link> {i.title}</li>)}</ul></div>
        )}
      </div>

      <div className="account-grid">
        <div className="stack">
          <section className="card stack">
            <h2>Chantier</h2>
            <dl className="facts">
              <dt>Site</dt><dd><Link to={`/sites/${p.siteId}`}>{p.siteName ?? "—"}</Link></dd><dt>Lieu exact</dt><dd>{whereOf(p)}</dd><dt>Horaires</dt><dd>{spanOf(p)}</dd>
              <dt>Responsable</dt><dd>{p.holder?.fullName ?? "—"}</dd><dt>Demandé par</dt><dd>{p.requester?.fullName ?? "—"}</dd>
              {p.company && <><dt>Entreprise</dt><dd>{p.company}</dd></>}
              <dt>Intervenants</dt><dd>{p.workers.join(", ")}</dd>
              {p.isolations && <><dt>Consignations</dt><dd>{p.isolations}</dd></>}
              {p.description && <><dt>Détails</dt><dd>{p.description}</dd></>}
            </dl>
          </section>
          <section className="card stack"><h2>Précautions avant de commencer</h2><Checks items={p.checks} /></section>
          {["handed_back", "closed"].includes(p.status) && p.startedAt && <section className="card stack"><h2>Remise en état</h2><Checks items={p.closing} /></section>}
        </div>
        <div className="stack">
          {(p.gasRequired || p.gasTests.length > 0) && (
            <section className="card stack">
              <div className="card-head"><h2>Gaz</h2>{last ? <span className={`pill ${last.ok ? "p-verified" : "p-late"}`}>{last.ok ? "Conforme" : "Hors limites"}</span> : <span className="pill p-open">Pas encore mesuré</span>}</div>
              {p.gasTests.length > 0 && (
                <div className="table-wrap"><table>
                  <thead><tr><th>Heure</th><th>O2 %</th><th>LIE %</th><th>H2S</th><th>CO</th><th>Par</th></tr></thead>
                  <tbody>{[...p.gasTests].reverse().map((g) => <tr key={g.at} className={g.ok ? "" : "late"}><td className="nowrap">{formatDate(g.at)}</td><td>{n(g.o2)}</td><td>{n(g.lel)}</td><td>{n(g.h2s)}</td><td>{n(g.co)}</td><td className="small">{g.by?.fullName}</td></tr>)}</tbody>
                </table></div>
              )}
              <p className="muted small">Limites : O2 {n(p.gasLimits.o2Min)} à {n(p.gasLimits.o2Max)} % ; gaz inflammable sous {n(p.gasLimits.lelMax)} % de la LIE ; H2S sous {n(p.gasLimits.h2sMax)} ppm ; CO sous {n(p.gasLimits.coMax)} ppm.</p>
            </section>
          )}
          {p.photos.length > 0 && <section className="card stack"><h2>Photos</h2><div className="permit-photos">{p.photos.map((x) => <Photo key={x.id} {...x} />)}</div></section>}
          <section className="card stack">
            <h2>Signatures et suivi</h2>
            <ul className="timeline">
              {[...p.events].reverse().map((e, i) => (
                <li key={i}><strong>{PERMIT_EVENTS[e.event] ?? e.event}</strong><div className="muted small">{formatDate(e.at)} · {e.by?.fullName ?? "DerrickSafe, automatique"}</div>{e.comment && <blockquote>{e.comment}</blockquote>}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {dialog === "approve" && <TextDialog title="Signer le permis" action="Je signe" label={clash ? "Comment ces travaux sont-ils coordonnés ?" : "Remarque"} required={clash}
        hint={`Vous confirmez que ${p.title.toLowerCase()} peut se faire à ${p.place}, avec les précautions listées. Votre nom et l'heure sont enregistrés.`}
        onSend={(t) => permitsApi.approve(p.id, t || undefined)} onClose={close} onDone={done("Permis signé")} />}
      {dialog === "reject" && <TextDialog title="Refuser le permis" action="Refuser" danger required label="Motif" onSend={(t) => permitsApi.reject(p.id, t)} onClose={close} onDone={done("Permis refusé")} />}
      {dialog === "cancel" && <TextDialog title="Annuler le permis" action="Annuler ce permis" danger label="Motif" onSend={(t) => permitsApi.cancel(p.id, t || undefined)} onClose={close} onDone={done("Permis annulé")} />}
      {dialog === "suspend" && <TextDialog title="Arrêter le travail" action="Arrêter maintenant" danger required label="Quel est le danger ?" hint="Le responsable des travaux est prévenu tout de suite dans l'application. Prévenez aussi l'équipe de vive voix."
        onSend={(t) => permitsApi.suspend(p.id, t)} onClose={close} onDone={done("Travail arrêté")} />}
      {dialog === "resume" && <TextDialog title="Autoriser la reprise" action="Reprendre" label="Ce qui a été corrigé" onSend={(t) => permitsApi.resume(p.id, t || undefined)} onClose={close} onDone={done("Reprise autorisée")} />}
      {dialog === "move" && <RescheduleDialog permit={p} onClose={close} onDone={done("Horaires changés")} />}
      {dialog === "gas" && <GasDialog permit={p} onClose={close} onDone={done("Mesure enregistrée")} />}
      {dialog === "close" && <CloseDialog permit={p} onClose={close} onDone={(x) => done(x.status === "closed" ? "Permis clos" : "Zone à reprendre")(x)} />}
      {dialog === "start" && <ChecksDialog title="Commencer le travail" intro="Vérifiez chaque point sur place, avec l'équipe." items={p.checks} action="Commencer le travail"
        onSend={(c) => permitsApi.start(p.id, c)} onClose={close} onDone={done("Travail commencé")} />}
      {dialog === "handBack" && <ChecksDialog title="Rendre la zone" intro="Le superviseur viendra vérifier." items={p.closing} action="Rendre la zone"
        onSend={(c) => permitsApi.handBack(p.id, c)} onClose={close} onDone={done("Zone rendue")} />}
    </div>
  );
}
