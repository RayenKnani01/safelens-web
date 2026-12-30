import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AuthShell, DoneMark } from "../components/AuthShell";
import { CodeField, ResendCode } from "../components/CodeField";
import { PasswordField, passwordOk } from "../components/PasswordField";
import { authApi, ROLE_LABELS, type AuthOptions, type Challenge, type Role } from "../lib/api";

const ROLES: Role[] = ["inspector", "supervisor", "hse_manager", "viewer"];

/** Demande de compte : adresse vérifiée par un code, puis décision d'un administrateur. */
export function RegisterPage() {
  const [form, setForm] = useState({ fullName: "", email: "", password: "", role: "inspector" as Role, note: "", language: "fr" });
  const [options, setOptions] = useState<AuthOptions | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { authApi.options().then(setOptions).catch(() => undefined); }, []);
  const run = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try { await fn(); } catch (e) { setError((e as Error).message); setCode(""); } finally { setBusy(false); }
  };
  const start = () => run(async () => { setChallenge(await authApi.register({ ...form, email: form.email.trim() })); });
  const confirm = (v: string) => run(async () => { await authApi.verifyRegister(challenge!.challengeId, v); setDone(true); });
  const typeCode = (v: string) => { setCode(v); if (v.length === 6 && !busy) void confirm(v); };

  if (done) {
    return (
      <AuthShell title="Demande envoyée" intro="Un administrateur va la vérifier et choisir vos sites. Vous recevrez un e-mail avec sa réponse.">
        <DoneMark />
        <Link className="btn outline center-text" to="/login">Retour à la connexion</Link>
      </AuthShell>
    );
  }
  if (challenge) {
    return (
      <AuthShell title="Vérifiez votre adresse" onSubmit={() => confirm(code)}
        intro={<>Un code a été envoyé à <strong>{challenge.emailHint}</strong>. Il expire dans 10 minutes.</>}>
        <CodeField value={code} onChange={typeCode} />
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy || code.length < 6}>{busy ? "Vérification…" : "Valider"}</button>
        <ResendCode challengeId={challenge.challengeId} onError={setError} />
        <button type="button" className="link small" onClick={() => { setChallenge(null); setCode(""); setError(""); }}>← Corriger mes informations</button>
      </AuthShell>
    );
  }
  if (options && !options.signup) {
    return (
      <AuthShell title="Demander un compte" intro="Les demandes de compte sont fermées. Contactez un administrateur DerrickSafe pour recevoir une invitation.">
        <Link className="btn outline center-text" to="/login">Retour à la connexion</Link>
      </AuthShell>
    );
  }
  const ready = form.fullName.trim().length > 1 && form.email.includes("@") && passwordOk(form.password);
  return (
    <AuthShell title="Demander un compte" intro="Un administrateur valide chaque demande avant le premier accès." onSubmit={start}>
      <label>Nom complet<input autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
      <label>
        Email professionnel
        <input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder={options?.domains.length ? `prenom.nom@${options.domains[0]}` : "prenom.nom@exemple.tn"} />
        {!!options?.domains.length && <small className="rule">Adresses acceptées : {options.domains.map((d) => `@${d}`).join(", ")}</small>}
      </label>
      <PasswordField label="Mot de passe" isNew value={form.password} onChange={(password) => setForm({ ...form, password })} />
      <label>
        Votre fonction
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
      </label>
      <label>
        Message pour l'administrateur (facultatif)
        <textarea rows={2} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Site, équipe, responsable…" />
      </label>
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn primary" disabled={busy || !ready}>{busy ? "Envoi…" : "Recevoir le code"}</button>
      <div className="auth-links"><Link to="/login">J'ai déjà un compte</Link></div>
    </AuthShell>
  );
}
