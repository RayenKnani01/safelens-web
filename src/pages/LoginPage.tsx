import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { AuthShell } from "../components/AuthShell";
import { CodeField, ResendCode } from "../components/CodeField";
import { PasswordField } from "../components/PasswordField";
import { ApiError, authApi, type AuthOptions, type LoginChallenge } from "../lib/api";

export function LoginPage() {
  const { user, login, verify } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string; email?: string } | null;
  const from = state?.from ?? "/";

  const [email, setEmail] = useState(state?.email ?? "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [options, setOptions] = useState<AuthOptions | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { authApi.options().then(setOptions).catch(() => undefined); }, []);
  if (user) return <Navigate to={from} replace />;

  const run = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try { await fn(); } catch (e) {
      setError(e instanceof Error ? e.message : "Connexion impossible");
      setCode("");
      // Compte réservé au mobile, bloqué ou désactivé : le code ne sert plus à rien.
      if (e instanceof ApiError && e.status !== 400 && e.status !== 0) setChallenge(null);
    } finally { setBusy(false); }
  };
  const start = () => run(async () => {
    const c = await login(email.trim(), password);
    if (c) { setChallenge(c); setRecovery(false); setCode(""); } else navigate(from, { replace: true });
  });
  const confirm = (value: string) => run(async () => {
    await verify(email.trim(), challenge!.challengeId, value);
    navigate(from, { replace: true });
  });
  /** Le sixième chiffre valide tout seul. */
  const typeCode = (v: string) => { setCode(v); if (v.length === 6 && !busy) void confirm(v); };

  if (challenge) {
    const app = challenge.method === "totp";
    return (
      <AuthShell title="Vérification" onSubmit={() => confirm(code.trim())} intro={
        recovery ? "Saisissez l'un des codes de secours gardés à l'activation. Il ne servira qu'une fois."
          : app ? "Ouvrez votre application d'authentification et recopiez le code DerrickSafe."
            : <>Nouvel appareil : un code a été envoyé à <strong>{challenge.emailHint}</strong>. Il expire dans 10 minutes.</>}>
        {recovery
          ? <label>Code de secours<input className="code-input" autoFocus maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} /></label>
          : <CodeField value={code} onChange={typeCode} />}
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy || code.trim().length < 6}>{busy ? "Vérification…" : "Valider"}</button>
        {app ? <button type="button" className="link small" onClick={() => { setRecovery(!recovery); setCode(""); setError(""); }}>
          {recovery ? "Utiliser l'application d'authentification" : "Téléphone perdu ? Utiliser un code de secours"}</button>
          : <ResendCode challengeId={challenge.challengeId} onError={setError} />}
        <button type="button" className="link small" onClick={() => { setChallenge(null); setError(""); }}>← Retour à la connexion</button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Connexion" intro="Accès réservé aux superviseurs, responsables HSE, direction et administrateurs." onSubmit={start}>
      <label>
        Email professionnel
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@etap.com.tn" />
      </label>
      <PasswordField label="Mot de passe" value={password} onChange={setPassword} />
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn primary" disabled={busy || !email || !password}>{busy ? "Connexion…" : "Se connecter"}</button>
      <div className="auth-links">
        {options?.reset !== false && <Link to="/forgot" state={{ email }}>Mot de passe oublié ?</Link>}
        {options?.signup && <Link to="/register">Demander un compte</Link>}
        <Link to="/invitation">J'ai reçu une invitation</Link>
      </div>
    </AuthShell>
  );
}
