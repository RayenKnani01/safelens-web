import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { LANGUAGES } from "../components/AccountDialogs";
import { Avatar } from "../components/Avatar";
import { CodeField, ResendCode } from "../components/CodeField";
import { ConfirmButton, CopyBox } from "../components/Modal";
import { PasswordField, passwordOk } from "../components/PasswordField";
import { PhotoDialog } from "../components/PhotoDialog";
import { useToast } from "../components/Toast";
import { authApi, ROLE_LABELS, type Challenge, type SessionInfo } from "../lib/api";

/** Une carte = un formulaire avec sa propre erreur. */
function Section({ title, side, error, onSubmit, children }: { title: string; side?: ReactNode; error?: string; onSubmit?: () => void; children: ReactNode }) {
  return (
    <form className="card stack account-card" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit?.(); }}>
      <div className="card-head"><h2>{title}</h2>{side}</div>
      {children}
      {error && <div className="alert" role="alert">{error}</div>}
    </form>
  );
}
function useRun() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { error, setError, busy, run };
}

function Photo() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { error, busy, run } = useRun();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  return (
    <>
      <div className="profile-photo">
        <Avatar name={user!.fullName} photo={user!.photo} size={88} />
        <div className="stack">
          <p className="muted small">Visible par les personnes connectées à DerrickSafe.</p>
          <div className="profile-photo-actions">
            <button type="button" className="btn outline" disabled={busy} onClick={() => input.current?.click()}>{user!.photo ? "Changer la photo" : "Ajouter une photo"}</button>
            {user!.photo && <ConfirmButton label="Supprimer" className="btn ghost" disabled={busy} onConfirm={() => run(async () => { setUser(await authApi.removePhoto()); toast("Photo supprimée"); })} />}
          </div>
        </div>
        {/* Vidé après chaque choix : reprendre le même fichier doit rouvrir la fenêtre. */}
        <input ref={input} type="file" accept="image/*" hidden aria-label="Photo de profil" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {file && <PhotoDialog file={file} onClose={() => setFile(null)} onSave={async (photo) => { setUser(await authApi.setPhoto(photo)); setFile(null); toast("Photo enregistrée"); }} />}
    </>
  );
}

function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { error, busy, run } = useRun();
  const [fullName, setName] = useState(user!.fullName);
  const [language, setLanguage] = useState(user!.language);
  const same = fullName.trim() === user!.fullName && language === user!.language;
  return (
    <Section title="Profil" side={<span className="pill p-done">{ROLE_LABELS[user!.role]}</span>} error={error}
      onSubmit={() => run(async () => { setUser(await authApi.updateMe({ fullName: fullName.trim(), language })); toast("Profil enregistré"); })}>
      <Photo />
      <label>Nom complet<input autoComplete="name" value={fullName} onChange={(e) => setName(e.target.value)} /></label>
      <label>
        Langue des e-mails
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </label>
      <div className="row-end"><button className="btn primary" disabled={busy || same || fullName.trim().length < 2}>Enregistrer</button></div>
    </Section>
  );
}

function Email() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { error, setError, busy, run } = useRun();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const confirm = () => run(async () => {
    setUser(await authApi.verifyEmail(challenge!.challengeId, code));
    setChallenge(null); setEmail(""); setPassword(""); setCode("");
    toast("Adresse changée");
  });
  if (challenge) {
    return (
      <Section title="Adresse e-mail" error={error} onSubmit={confirm}>
        <p className="muted small">Un code a été envoyé à <strong>{challenge.emailHint}</strong>.</p>
        <CodeField value={code} onChange={setCode} />
        <ResendCode challengeId={challenge.challengeId} onError={setError} />
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={() => setChallenge(null)}>Annuler</button>
          <button className="btn primary" disabled={busy || code.length < 6}>Confirmer</button>
        </div>
      </Section>
    );
  }
  return (
    <Section title="Adresse e-mail" error={error} onSubmit={() => run(async () => setChallenge(await authApi.changeEmail(email.trim(), password)))}>
      <p className="muted small">Adresse actuelle : <strong>{user!.email}</strong></p>
      <label>Nouvelle adresse<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <PasswordField label="Mot de passe actuel" value={password} onChange={setPassword} />
      <div className="row-end"><button className="btn primary" disabled={busy || !email.includes("@") || !password}>Recevoir le code</button></div>
    </Section>
  );
}

function Password() {
  const toast = useToast();
  const { error, busy, run } = useRun();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <Section title="Mot de passe" error={error} onSubmit={() => run(async () => {
      await authApi.changePassword(current, next);
      setCurrent(""); setNext("");
      toast("Mot de passe changé", "Vos autres appareils ont été déconnectés");
      window.dispatchEvent(new Event("safelens:sessions"));
    })}>
      <PasswordField label="Mot de passe actuel" value={current} onChange={setCurrent} />
      <PasswordField label="Nouveau mot de passe" isNew value={next} onChange={setNext} />
      <div className="row-end"><button className="btn primary" disabled={busy || !current || !passwordOk(next)}>Changer</button></div>
    </Section>
  );
}

function Authenticator() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { error, busy, run } = useRun();
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);

  if (recovery) {
    return (
      <Section title="Codes de secours">
        <p>Notez ces codes maintenant : ils ne seront plus affichés. Chacun remplace une fois le téléphone perdu.</p>
        <ul className="recovery">{recovery.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
        <CopyBox value={recovery.join(" ")} label="Tous les codes de secours" />
        <div className="row-end"><button type="button" className="btn primary" onClick={() => setRecovery(null)}>C'est noté</button></div>
      </Section>
    );
  }
  if (setup) {
    return (
      <Section title="Application d'authentification" error={error} onSubmit={() => run(async () => {
        const r = await authApi.totpEnable(code);
        setRecovery(r.recoveryCodes); setSetup(null); setCode("");
        setUser({ ...user!, totpEnabled: true });
        toast("Application activée");
        window.dispatchEvent(new Event("safelens:sessions"));
      })}>
        <ol className="totp-steps">
          <li>Installez une application gratuite, par exemple Google Authenticator ou Aegis.</li>
          <li>Scannez ce QR code, ou recopiez la clé.</li>
          <li>Saisissez le code à 6 chiffres affiché.</li>
        </ol>
        <img className="qr" src={setup.qr} alt="QR code à scanner avec l'application d'authentification" width={200} height={200} />
        <CopyBox value={setup.secret.replace(/(.{4})/g, "$1 ").trim()} label="Clé" />
        <CodeField value={code} onChange={setCode} />
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={() => { setSetup(null); setCode(""); }}>Annuler</button>
          <button className="btn primary" disabled={busy || code.length < 6}>Activer</button>
        </div>
      </Section>
    );
  }
  const on = !!user!.totpEnabled;
  return (
    <Section title="Application d'authentification" error={error} side={<span className={`pill ${on ? "p-verified" : "off"}`}>{on ? "Activée" : "Désactivée"}</span>}
      onSubmit={() => { if (!on) void run(async () => { setSetup(await authApi.totpSetup(password)); setPassword(""); }); }}>
      <p className="muted small">{on ? "Le code vient de votre téléphone à chaque nouvel appareil, même sans réseau." : "Plus sûr que l'e-mail : le code vient de votre téléphone, même sans réseau."}</p>
      <PasswordField label="Mot de passe actuel" value={password} onChange={setPassword} />
      <div className="row-end">
        {on ? <ConfirmButton label="Désactiver" disabled={busy || !password} onConfirm={() => run(async () => {
          await authApi.totpDisable(password); setPassword(""); setUser({ ...user!, totpEnabled: false }); toast("Application désactivée");
        })} /> : <button className="btn primary" disabled={busy || !password}>Activer</button>}
      </div>
    </Section>
  );
}

function Sessions() {
  const toast = useToast();
  const { error, run, busy } = useRun();
  const [list, setList] = useState<SessionInfo[] | null>(null);
  const load = useCallback(() => { authApi.sessions().then(setList).catch(() => setList([])); }, []);
  useEffect(() => {
    load();
    window.addEventListener("safelens:sessions", load);
    return () => window.removeEventListener("safelens:sessions", load);
  }, [load]);
  const ago = (s: string) => new Date(s).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
  return (
    <Section title="Appareils connectés" error={error} side={list && list.length > 1 ? (
      <ConfirmButton label="Déconnecter les autres" className="btn outline small" disabled={busy}
        onConfirm={() => run(async () => { await authApi.closeOthers(); load(); toast("Autres appareils déconnectés"); })} />) : undefined}>
      {list === null ? <p className="muted">Chargement…</p> : (
        <ul className="sessions">
          {list.map((s) => (
            <li key={s.id}>
              <span className="session-icon" aria-hidden="true">{s.platform === "mobile" ? "📱" : "💻"}</span>
              <div><strong>{s.deviceName}</strong>{s.current && <span className="tag">Cet appareil</span>}<div className="muted small">Vu le {ago(s.lastSeenAt)} · {s.ip}</div></div>
              {!s.current && <ConfirmButton label="Déconnecter" className="btn ghost small" disabled={busy} onConfirm={() => run(async () => { await authApi.closeSession(s.id); load(); })} />}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function AccountPage() {
  return (
    <div className="page">
      <div className="page-head"><div><h1>Mon compte</h1><p className="muted">Profil, mot de passe, double vérification et appareils connectés.</p></div></div>
      <div className="account-grid">
        <div className="stack"><Profile /><Password /><Email /></div>
        <div className="stack"><Authenticator /><Sessions /></div>
      </div>
    </div>
  );
}
