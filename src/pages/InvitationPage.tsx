import { useState } from "react";
import { Link } from "react-router-dom";
import { AuthShell, DoneMark } from "../components/AuthShell";
import { CodeField } from "../components/CodeField";
import { PasswordField, passwordOk } from "../components/PasswordField";
import { authApi, WEB_ROLES, type Role } from "../lib/api";

/** L'adresse arrive après le « # » du lien : elle n'est jamais envoyée dans une URL au serveur. */
const invited = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ""; } };

export function InvitationPage() {
  const [email, setEmail] = useState(invited);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try { setRole((await authApi.acceptInvite(email.trim(), code, password)).role); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (role) {
    const web = WEB_ROLES.includes(role);
    return (
      <AuthShell title="Compte activé" intro={web ? "Votre mot de passe est enregistré." : "Votre mot de passe est enregistré. Connectez-vous dans l'application mobile DerrickSafe."}>
        <DoneMark />
        {web && <Link className="btn primary center-text" to="/login" state={{ email }}>Se connecter</Link>}
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Activer mon compte" intro="Recopiez le code reçu avec l'invitation (valable 7 jours) et choisissez votre mot de passe." onSubmit={submit}>
      <label>Email professionnel<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <CodeField value={code} onChange={setCode} label="Code d'invitation" />
      <PasswordField label="Mot de passe" isNew value={password} onChange={setPassword} />
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn primary" disabled={busy || !email.includes("@") || code.length < 6 || !passwordOk(password)}>{busy ? "Activation…" : "Activer mon compte"}</button>
      <div className="auth-links"><Link to="/login">← Retour à la connexion</Link></div>
    </AuthShell>
  );
}
