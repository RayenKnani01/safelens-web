import { useState, type FormEvent } from "react";
import { DANGERS, emergenciesApi, refreshEmergencies, type DangerKind, type Emergency, type EmergencyDetail, type SiteReadiness } from "../lib/emergencies";
import { Modal } from "./Modal";

/** Faire évacuer un site, ou lancer un exercice. */
export function EvacuateDialog({ site, onClose, onDone }: { site: SiteReadiness; onClose: () => void; onDone: (e: EmergencyDetail) => void }) {
  const [drill, setDrill] = useState(true);
  const [kind, setKind] = useState<DangerKind>("unknown");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const silent = site.people.filter((p) => !p.reachable).length;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true); setError("");
    try {
      const e = await emergenciesApi.evacuate(site.siteId, drill, kind, message.trim());
      refreshEmergencies();
      onDone(e);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Modal title={`Alerter ${site.siteName}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="seg" role="radiogroup" aria-label="Type d'alerte">
          <button type="button" role="radio" aria-checked={drill} className={drill ? "on" : ""} onClick={() => setDrill(true)}>Exercice</button>
          <button type="button" role="radio" aria-checked={!drill} className={drill ? "" : "on danger"} onClick={() => setDrill(false)}>Vraie évacuation</button>
        </div>
        <p className="muted">{drill ? "Tout le monde reçoit une alerte marquée « Exercice » et répond à l'appel." : "Tout le monde reçoit une alerte d'évacuation et répond à l'appel. Déclenchez aussi l'alarme du site."}</p>
        <label>Danger<select value={kind} onChange={(e) => setKind(e.target.value as DangerKind)}>{Object.entries(DANGERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Précision (facultatif)<input value={message} maxLength={300} onChange={(e) => setMessage(e.target.value)} placeholder="Exemple : fuite près du bac 3, sortir par le nord" /></label>
        {silent > 0 && <div className="gps-warning">Alertes non activées : {silent} sur {site.people.length}. Ces téléphones ne sonneront pas si DerrickSafe est fermé.</div>}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn outline" onClick={onClose}>Annuler</button>
          <button className={`btn ${drill ? "primary" : "emg-btn"}`} disabled={busy}>{drill ? "Lancer l'exercice" : "Faire évacuer maintenant"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function CloseEmergencyDialog({ emergency: e, onClose, onDone }: { emergency: Emergency; onClose: () => void; onDone: (e: EmergencyDetail) => void }) {
  const [falseAlarm, setFalseAlarm] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = e.counts.waiting + e.counts.help;
  const needed = open > 0 && !falseAlarm;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true); setError("");
    try {
      const d = await emergenciesApi.close(e.id, falseAlarm ? "false_alarm" : "resolved", comment.trim());
      refreshEmergencies();
      onDone(d);
    } catch (x) { setError((x as Error).message); setBusy(false); }
  };

  return (
    <Modal title={e.drill ? "Terminer l'exercice" : "Terminer l'alerte"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {open > 0 ? <div className="gps-warning">{open} personne(s) sans réponse ou en attente d'aide.</div> : <p className="muted">Tout le monde a répondu et personne n'attend d'aide.</p>}
        {!e.drill && <label className="switch-row"><input type="checkbox" checked={falseAlarm} onChange={(x) => setFalseAlarm(x.target.checked)} /><span>C'était une fausse alerte</span></label>}
        <label>{needed ? "Pourquoi terminer maintenant ?" : "Bilan (facultatif)"}<textarea rows={3} maxLength={500} required={needed} minLength={needed ? 5 : undefined} value={comment} onChange={(x) => setComment(x.target.value)} /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn outline" onClick={onClose}>Continuer l'alerte</button>
          <button className="btn primary" disabled={busy}>Terminer</button>
        </div>
      </form>
    </Modal>
  );
}

export function SiteEmergencyDialog({ site, onClose, onDone }: { site: SiteReadiness; onClose: () => void; onDone: () => void }) {
  const [assemblyPoint, setPoint] = useState(site.assemblyPoint);
  const [emergencyPhone, setPhone] = useState(site.emergencyPhone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true); setError("");
    try { await emergenciesApi.updateSite(site.siteId, { assemblyPoint, emergencyPhone }); onDone(); }
    catch (x) { setError((x as Error).message); setBusy(false); }
  };

  return (
    <Modal title={`Consignes de ${site.siteName}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>Point de rassemblement<input value={assemblyPoint} maxLength={160} onChange={(e) => setPoint(e.target.value)} placeholder="Exemple : parking nord, face au poste de garde" /></label>
        <label>Numéro du poste d'urgence<input value={emergencyPhone} inputMode="tel" maxLength={19} onChange={(e) => setPhone(e.target.value)} placeholder="Exemple : 75 123 456" /></label>
        <p className="muted small">Affichés sur le téléphone pendant une alerte, même sans réseau.</p>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end"><button type="button" className="btn outline" onClick={onClose}>Annuler</button><button className="btn primary" disabled={busy}>Enregistrer</button></div>
      </form>
    </Modal>
  );
}
