import { useEffect, useState, type ReactNode } from "react";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card modal sites-picker" role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-head"><h2>{title}</h2><button type="button" className="btn ghost" aria-label="Fermer" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  );
}

/** Premier clic : « Confirmer ? » ; second clic : l'action. */
export function ConfirmButton({ label, confirm = "Confirmer ?", className = "btn outline", disabled, onConfirm }: {
  label: string; confirm?: string; className?: string; disabled?: boolean; onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={`${className}${armed ? " danger" : ""}`} disabled={disabled}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirm : label}
    </button>
  );
}

/** Texte à recopier (code, clé), avec un bouton « Copier ». */
export function CopyBox({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* copie refusée : le texte reste sélectionnable */ }
  };
  return (
    <div className="copy-box">
      <code aria-label={label}>{value}</code>
      <button type="button" className="btn outline" onClick={copy}>{copied ? "Copié" : "Copier"}</button>
    </div>
  );
}
