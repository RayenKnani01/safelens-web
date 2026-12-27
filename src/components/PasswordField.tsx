import { useState } from "react";

/** Même règle que le serveur. */
export const passwordOk = (p: string) => p.length >= 8 && /\p{L}/u.test(p) && /\p{N}/u.test(p);

export function PasswordField({ label, value, onChange, isNew = false, autoFocus = false }: {
  label: string; value: string; onChange: (v: string) => void; isNew?: boolean; autoFocus?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <label>
      {label}
      <span className="pass">
        <input type={shown ? "text" : "password"} autoComplete={isNew ? "new-password" : "current-password"} maxLength={72} autoFocus={autoFocus}
          value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="link small" onClick={() => setShown(!shown)}>{shown ? "Masquer" : "Afficher"}</button>
      </span>
      {isNew && <small className={passwordOk(value) ? "rule ok" : "rule"}>{passwordOk(value) ? "✓ " : ""}8 caractères au moins, avec une lettre et un chiffre</small>}
    </label>
  );
}
