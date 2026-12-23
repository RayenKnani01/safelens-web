import { useEffect, useState } from "react";
import { authApi } from "../lib/api";

/** Saisie du code à 6 chiffres. Un seul champ : le collage et le remplissage automatique marchent partout. */
export function CodeField({ value, onChange, label = "Code à 6 chiffres" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <label>
      {label}
      <input className="code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" autoFocus
        value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
    </label>
  );
}

/** « Renvoyer le code », possible toutes les 30 secondes. */
export function ResendCode({ challengeId, onError }: { challengeId: string; onError: (message: string) => void }) {
  const [wait, setWait] = useState(30);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    onError("");
    setWait(30);
    try {
      await authApi.resend(challengeId);
      setSent(true);
    } catch (e) { setSent(false); onError((e as Error).message); }
  };

  return (
    <p className="small muted">
      {sent && <>Nouveau code envoyé. </>}
      {wait > 0 ? <>Rien reçu ? Regardez les indésirables, ou renvoyez le code dans {wait} s.</>
        : <button type="button" className="link" onClick={resend}>Renvoyer le code</button>}
    </p>
  );
}
