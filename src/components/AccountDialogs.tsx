import { useState, type FormEvent } from "react";
import { ROLE_LABELS, usersApi, type AdminUser, type InviteResult, type Role } from "../lib/api";
import type { Site } from "../lib/sites";
import { ConfirmButton, CopyBox, Modal } from "./Modal";
import { SiteChecks } from "./SitesPicker";

export const ROLES = Object.keys(ROLE_LABELS) as Role[];
/** Ces rôles suivent tous les sites : pas besoin de leur en affecter. */
export const ALL_SITES: Role[] = ["hse_manager", "viewer", "admin"];
export const LANGUAGES: [string, string][] = [["fr", "Français"], ["ar", "العربية"], ["en", "English"]];

type Common = { sites: Site[]; max: number; onClose: () => void };

function useSend(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (fn: () => Promise<void>, close = true) => {
    setBusy(true);
    setError("");
    try { await fn(); if (close) onClose(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, error, send };
}

/** Rôle puis sites, pour une invitation ou une demande à valider. */
function RoleAndSites({ role, setRole, ids, setIds, sites, max }: {
  role: Role; setRole: (r: Role) => void; ids: string[]; setIds: (ids: string[]) => void; sites: Site[]; max: number;
}) {
  return (
    <>
      <label>
        Rôle
        <select value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
      </label>
      {ALL_SITES.includes(role) ? <p className="small muted">Ce rôle suit tous les sites.</p> : (
        <fieldset className="site-field"><legend>Sites ({ids.length} / {max})</legend><SiteChecks sites={sites} ids={ids} max={max} onChange={setIds} /></fieldset>
      )}
    </>
  );
}

export function ApproveDialog({ user, sites, max, onClose, onDone }: Common & { user: AdminUser; onDone: (u: AdminUser) => void }) {
  const [role, setRole] = useState<Role>(user.role);
  const [ids, setIds] = useState<string[]>([]);
  const { busy, error, send } = useSend(onClose);
  return (
    <Modal title={`Valider ${user.fullName}`} onClose={onClose}>
      <p className="muted small">{user.email} pourra se connecter tout de suite et recevra un e-mail.</p>
      <RoleAndSites {...{ role, setRole, ids, setIds, sites, max }} />
      {role === "admin" && <p className="alert">Un administrateur peut tout modifier, y compris votre compte.</p>}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="row-end">
        <button className="btn ghost" onClick={onClose}>Annuler</button>
        <button className="btn primary" disabled={busy}
          onClick={() => send(async () => onDone(await usersApi.approve(user.id, { role, siteIds: ALL_SITES.includes(role) ? [] : ids })))}>Valider le compte</button>
      </div>
    </Modal>
  );
}

export function RejectDialog({ user, onClose, onDone }: { user: AdminUser; onClose: () => void; onDone: (u: AdminUser) => void }) {
  const [reason, setReason] = useState("");
  const { busy, error, send } = useSend(onClose);
  return (
    <Modal title={`Refuser ${user.fullName}`} onClose={onClose}>
      <label>
        Motif envoyé par e-mail (facultatif)
        <textarea rows={3} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Exemple : utilisez votre adresse professionnelle." />
      </label>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="row-end">
        <button className="btn ghost" onClick={onClose}>Annuler</button>
        <button className="btn outline danger" disabled={busy} onClick={() => send(async () => onDone(await usersApi.reject(user.id, reason)))}>Refuser la demande</button>
      </div>
    </Modal>
  );
}

export function InviteDialog({ sites, max, onClose, onDone }: Common & { onDone: (r: InviteResult) => void }) {
  const [form, setForm] = useState({ fullName: "", email: "", language: "fr" });
  const [role, setRole] = useState<Role>("inspector");
  const [ids, setIds] = useState<string[]>([]);
  const { busy, error, send } = useSend(onClose);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(async () => onDone(await usersApi.invite({ ...form, email: form.email.trim(), role, siteIds: ALL_SITES.includes(role) ? [] : ids })));
  };
  return (
    <Modal title="Inviter une personne" onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <p className="muted small">Elle reçoit un code valable 7 jours et choisit elle-même son mot de passe.</p>
        <label>Nom complet<input autoFocus value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
        <div className="two-fields">
          <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>
            Langue
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        </div>
        <RoleAndSites {...{ role, setRole, ids, setIds, sites, max }} />
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || form.fullName.trim().length < 2 || !form.email.includes("@")}>{busy ? "Envoi…" : "Inviter"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** L'e-mail ne peut pas partir : l'administrateur transmet le code lui-même. */
export function InviteCodeDialog({ result, onClose }: { result: InviteResult; onClose: () => void }) {
  return (
    <Modal title="Code à transmettre" onClose={onClose}>
      <p>Aucun e-mail ne peut partir vers {result.user.email}. Donnez ce code à {result.user.fullName} :</p>
      <CopyBox value={result.code!} label="Code d'invitation" />
      <p className="muted small">Sur l'écran de connexion (web ou mobile) : « J'ai reçu une invitation ». Le code marche une fois, pendant 7 jours, et ne sera plus affiché.</p>
      <div className="row-end"><button className="btn primary" onClick={onClose}>C'est noté</button></div>
    </Modal>
  );
}

const when = (s: string | null) => (s ? new Date(s).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—");

/** Dépannage d'un compte actif. */
export function ManageDialog({ user, self, onClose, onChange, onNotice }: {
  user: AdminUser; self: boolean; onClose: () => void; onChange: (u: AdminUser) => void; onNotice: (title: string) => void;
}) {
  const { busy, error, send } = useSend(onClose);
  return (
    <Modal title={user.fullName} onClose={onClose}>
      <dl className="facts">
        <dt>Email</dt><dd>{user.email}{user.emailVerified ? " · vérifié" : ""}</dd>
        <dt>Compte créé</dt><dd>{when(user.createdAt)}</dd>
        <dt>Dernière connexion</dt><dd>{user.lastLoginAt ? when(user.lastLoginAt) : "Jamais"}</dd>
        <dt>Double vérification</dt><dd>{user.totpEnabled ? "Application d'authentification" : "Code par e-mail"}</dd>
        {user.lockedUntil && <><dt>Connexion bloquée</dt><dd className="late">jusqu'à {new Date(user.lockedUntil).toLocaleTimeString("fr-FR", { timeStyle: "short" })}, après 5 mauvais mots de passe</dd></>}
      </dl>
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="stack manage-actions">
        {user.lockedUntil && <button className="btn primary" disabled={busy} onClick={() => send(async () => { onChange(await usersApi.unlock(user.id)); onNotice("Compte débloqué"); })}>Débloquer la connexion</button>}
        <ConfirmButton label="Déconnecter de tous ses appareils" disabled={busy} onConfirm={() => send(async () => { await usersApi.logout(user.id); onNotice("Appareils déconnectés"); })} />
        {user.totpEnabled && <ConfirmButton label="Téléphone perdu : retirer l'application d'authentification" disabled={busy}
          onConfirm={() => send(async () => { await usersApi.resetTotp(user.id); onChange({ ...user, totpEnabled: false }); onNotice("Application retirée"); })} />}
        {!self && (user.isActive
          ? <ConfirmButton label="Désactiver le compte" disabled={busy} onConfirm={() => send(async () => { onChange(await usersApi.update(user.id, { isActive: false })); onNotice("Compte désactivé"); })} />
          : <button className="btn outline" disabled={busy} onClick={() => send(async () => { onChange(await usersApi.update(user.id, { isActive: true })); onNotice("Compte réactivé"); })}>Réactiver le compte</button>)}
      </div>
    </Modal>
  );
}
