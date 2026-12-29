import type { FormEvent, ReactNode } from "react";
import { Embers } from "./Embers";

/** Photo à gauche, carte à droite : connexion, demande de compte, mot de passe oublié, invitation. */
export function AuthShell({ title, intro, onSubmit, children }: { title: string; intro?: ReactNode; onSubmit?: () => void; children: ReactNode }) {
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit?.(); };
  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-photo" aria-hidden="true" />
        <Embers />
        <div className="brand light"><img src="/logo-white.svg" alt="DerrickSafe" width={1784} height={520} /></div>
        <h1>La sécurité sur site,<br />rapportée en quelques secondes.</h1>
        <p>Back-office HSE : incidents, workflow de validation, actions correctives et indicateurs.</p>
      </section>
      <section className="login-panel">
        <form onSubmit={submit} className="card login-card" noValidate>
          <h2>{title}</h2>
          {intro && <p className="muted">{intro}</p>}
          {children}
        </form>
      </section>
    </div>
  );
}

/** Dernier écran d'un parcours : coche animée et explication. */
export function DoneMark() {
  return (
    <svg className="done-mark" viewBox="0 0 52 52" width="64" height="64" aria-hidden="true">
      <circle className="toast-ring" cx="26" cy="26" r="24" />
      <path className="toast-check" d="M15 27l8 8 15-17" />
    </svg>
  );
}
