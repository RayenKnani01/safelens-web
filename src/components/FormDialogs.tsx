import { useState } from "react";
import { Modal } from "./Modal";

/** Envoi avec son attente et son erreur ; `onDone` ferme la fenêtre si tout va bien. */
export function useSend<T>(onDone: (result: T) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (fn: () => Promise<T>) => {
    setBusy(true);
    setError("");
    try { onDone(await fn()); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return { busy, error, send };
}

/** Une décision avec un texte et un bouton : signer, refuser, arrêter… */
export function TextDialog<T>({ title, label, hint, action, danger, required, onSend, onClose, onDone }: {
  title: string; label: string; hint?: string; action: string; danger?: boolean; required?: boolean;
  onSend: (text: string) => Promise<T>; onClose: () => void; onDone: (result: T) => void;
}) {
  const [text, setText] = useState("");
  const { busy, error, send } = useSend(onDone);
  return (
    <Modal title={title} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(() => onSend(text.trim())); }}>
        {hint && <p className="muted small">{hint}</p>}
        <label>{label}{!required && " (facultatif)"}<textarea rows={3} autoFocus maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          <button className={`btn ${danger ? "outline danger" : "primary"}`} disabled={busy || (required && text.trim().length < 3)}>{busy ? "Envoi…" : action}</button>
        </div>
      </form>
    </Modal>
  );
}
