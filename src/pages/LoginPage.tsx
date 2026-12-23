import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Embers } from "../components/Embers";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-photo" aria-hidden="true" />
        <Embers />
        <div className="brand light"><span className="brand-mark">S</span> SafeLens</div>
        <h1>La sécurité sur site,<br />rapportée en quelques secondes.</h1>
        <p>Back-office HSE : incidents, workflow de validation, actions correctives et indicateurs.</p>
      </section>
      <section className="login-panel">
        <form onSubmit={submit} className="card login-card" noValidate>
          <h2>Connexion</h2>
          <p className="muted">Accès réservé aux superviseurs, responsables HSE, direction et administrateurs.</p>
          <label>
            Email professionnel
            <input type="email" autoComplete="username" value={email} required
              onChange={(e) => setEmail(e.target.value)} placeholder="prenom.nom@etap.com.tn" />
          </label>
          <label>
            Mot de passe
            <input type="password" autoComplete="current-password" value={password} required
              onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <div className="alert" role="alert">{error}</div>}
          <button className="btn primary" disabled={busy || !email || !password}>
            {busy ? "Connexion…" : "Se connecter"}
          </button>
        </form>
      </section>
    </div>
  );
}
