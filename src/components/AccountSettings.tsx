import { useState } from "react";
import { settingsApi, type AppSettings } from "../lib/api";
import { useToast } from "./Toast";

const MAIL = {
  smtp: ["p-verified", "Envoi actif", "Les codes et les invitations partent par e-mail."],
  console: ["p-open", "Mode développement", "SMTP_USER et SMTP_PASS sont vides : les codes s'affichent dans la fenêtre du serveur (Backend 3000)."],
  off: ["p-late", "Envoi désactivé", "SMTP_USER et SMTP_PASS sont vides : pas de demande de compte, de code ni de mot de passe oublié. Les invitations donnent un code à transmettre."],
} as const;

/** Qui peut demander un compte, l'évacuation automatique, combien de sites par personne, la limite de vent, et l'état des e-mails. */
export function AccountSettings({ settings, onChange }: { settings: AppSettings; onChange: (s: AppSettings) => void }) {
  const toast = useToast();
  const [max, setMax] = useState(settings.maxSitesPerUser);
  const [delay, setDelay] = useState(settings.autoEvacuationDelay);
  const [wind, setWind] = useState(settings.windLimit);
  const [domains, setDomains] = useState(settings.allowedEmailDomains.join(", "));
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const save = (body: Partial<Omit<AppSettings, "mail">>) => run(async () => { onChange(await settingsApi.update(body)); toast("Réglages enregistrés"); });
  const [tone, label, text] = MAIL[settings.mail];

  return (
    <div className="stack">
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="card stack">
        <h2>Demandes de compte</h2>
        <label className="switch-row">
          <input type="checkbox" checked={settings.signupEnabled} disabled={busy} onChange={(e) => save({ signupEnabled: e.target.checked })} />
          <span>Afficher « Demander un compte » sur l'écran de connexion<small className="muted">Chaque demande attend votre validation. Les invitations marchent toujours.</small></span>
        </label>
        <label>
          Domaines acceptés
          <span className="inline-field">
            <input value={domains} placeholder="etap.com.tn, exemple.tn" onChange={(e) => setDomains(e.target.value)} />
            <button type="button" className="btn outline" disabled={busy} onClick={() => save({ allowedEmailDomains: domains.split(/[\s,;]+/).filter(Boolean) })}>Enregistrer</button>
          </span>
          <small className="rule">Vide : toutes les adresses sont acceptées.</small>
        </label>
      </div>
      <div className="card stack">
        <h2>Évacuation automatique</h2>
        <label className="switch-row">
          <input type="checkbox" checked={settings.autoEvacuation} disabled={busy} onChange={(e) => save({ autoEvacuation: e.target.checked })} />
          <span>Évacuer le site quand un rapport montre un danger grave qui s'étend<small className="muted">Feu, fumée, gaz ou fuite critique. Jamais pour un casque manquant, une chute ou un déversement.</small></span>
        </label>
        <label>
          Secondes pour annuler avant le départ
          <span className="inline-field">
            <input type="number" min={5} max={60} value={delay} disabled={!settings.autoEvacuation} onChange={(e) => setDelay(Number(e.target.value))} />
            <button type="button" className="btn outline" disabled={busy || !settings.autoEvacuation || !Number.isInteger(delay) || delay < 5 || delay > 60} onClick={() => save({ autoEvacuationDelay: delay })}>Enregistrer</button>
          </span>
          <small className="rule">La personne qui fait le rapport voit le compte à rebours sur son téléphone. S'il se coupe, l'évacuation part quand même.</small>
        </label>
      </div>
      <div className="card stack">
        <h2>Sites</h2>
        <label>
          Sites maximum par personne
          <span className="inline-field">
            <input type="number" min={1} max={50} value={max} onChange={(e) => setMax(Number(e.target.value))} />
            <button type="button" className="btn outline" disabled={busy || !Number.isInteger(max) || max < 1 || max > 50} onClick={() => save({ maxSitesPerUser: max })}>Enregistrer</button>
          </span>
        </label>
      </div>
      <div className="card stack">
        <h2>Météo</h2>
        <label>
          Rafales qui arrêtent le levage et le travail en hauteur, en km/h
          <span className="inline-field">
            <input type="number" min={20} max={72} value={wind} onChange={(e) => setWind(Number(e.target.value))} />
            <button type="button" className="btn outline" disabled={busy || !Number.isInteger(wind) || wind < 20 || wind > 72} onClick={() => save({ windLimit: wind })}>Enregistrer</button>
          </span>
          <small className="rule">45 km/h : limite courante des nacelles d'extérieur (norme EN 280). Baissez-la si vos engins supportent moins. 72 km/h au plus, limite des grues à tour.</small>
        </label>
      </div>
      <div className="card stack">
        <div className="card-head"><h2>E-mails</h2><span className={`pill ${tone}`}>{label}</span></div>
        <p className="muted small">{text}</p>
        {settings.mail !== "off" && (
          <label>
            Envoyer un e-mail d'essai à
            <span className="inline-field">
              <input type="email" placeholder="votre.adresse@gmail.com" value={to} onChange={(e) => setTo(e.target.value)} />
              <button type="button" className="btn outline" disabled={busy || !to.includes("@")}
                onClick={() => run(async () => { await settingsApi.testMail(to.trim()); toast("E-mail d'essai envoyé", to.trim()); })}>Envoyer</button>
            </span>
          </label>
        )}
      </div>
    </div>
  );
}
