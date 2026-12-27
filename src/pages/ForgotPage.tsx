import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthShell, DoneMark } from "../components/AuthShell";
import { CodeField, ResendCode } from "../components/CodeField";
import { PasswordField, passwordOk } from "../components/PasswordField";
import { authApi, type Challenge } from "../lib/api";

export function ForgotPage() {
  const [email, setEmail] = useState((useLocation().state as { email?: string } | null)?.email ?? "");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  if (done) {
    return (
      <AuthShell title="Mot de passe changé" intro="Tous vos appareils ont été déconnectés. Connectez-vous avec le nouveau mot de passe.">
        <DoneMark />
        <Link className="btn primary center-text" to="/login" state={{ email }}>Se connecter</Link>
      </AuthShell>
    );
  }
  if (challenge) {
    return (
      <AuthShell title="Nouveau mot de passe" onSubmit={() => run(async () => { await authApi.reset(challenge.challengeId, code, password); setDone(true); })}
        intro={<>Si <strong>{challenge.emailHint}</strong> a un compte actif, un code vient d'y être envoyé.</>}>
        <CodeField value={code} onChange={setCode} />
        <PasswordField label="Nouveau mot de passe" isNew value={password} onChange={setPassword} />
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy || code.length < 6 || !passwordOk(password)}>{busy ? "Enregistrement…" : "Changer le mot de passe"}</button>
        <ResendCode challengeId={challenge.challengeId} onError={setError} />
        <button type="button" className="link small" onClick={() => { setChallenge(null); setCode(""); setError(""); }}>← Changer d'adresse</button>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Mot de passe oublié" intro="Saisissez votre adresse : vous recevrez un code pour en choisir un nouveau."
      onSubmit={() => run(async () => { setChallenge(await authApi.forgot(email.trim())); })}>
      <label>Email professionnel<input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn primary" disabled={busy || !email.includes("@")}>{busy ? "Envoi…" : "Recevoir le code"}</button>
      <div className="auth-links"><Link to="/login">← Retour à la connexion</Link></div>
    </AuthShell>
  );
}
