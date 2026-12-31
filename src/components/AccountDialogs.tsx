import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ROLE_LABELS, usersApi, type AdminUser, type Departure, type InviteResult, type Role } from "../lib/api";
import type { Site } from "../lib/sites";
import { ConfirmButton, CopyBox, Modal } from "./Modal";
import { SiteChecks } from "./SitesPicker";

/** Ces rôles suivent tous les sites : pas besoin de leur en affecter. */
export const ALL_SITES: Role[] = ["hse_manager", "viewer", "admin"];
export const LANGUAGES: [string, string][] = [["fr", "Français"], ["ar", "العربية"], ["en", "English"]];

/** `sites` et `roles` : ce que la personne connectée peut donner. */
type Common = { roles: Role[]; sites: Site[]; max: number; onClose: () => void };

/** Sites de cette personne que je ne gère pas : ils restent tels quels. */
export const keptSites = (user: AdminUser, sites: Site[], all: Site[]) => (sites.length === all.length ? [] : all.filter((s) => user.siteIds.includes(s.id) && !sites.some((x) => x.id === s.id)));
export const KeptSites = ({ kept }: { kept: Site[] }) => (kept.length ? <p className="small muted">Travaille aussi sur {kept.map((s) => s.name).join(", ")} : vous ne pouvez pas le changer.</p> : null);
const onlyOne = (sites: Site[]) => (sites.length === 1 ? [sites[0].id] : []);

function useSend(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clear = () => setError("");
  const send = async (fn: () => Promise<void>, close = true) => {
    setBusy(true);
    setError("");
    try { await fn(); if (close) onClose(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, error, send, clear };
}

/** Rôle puis sites, pour une invitation ou une demande à valider. */
function RoleAndSites({ roles, role, setRole, ids, setIds, sites, max }: {
  roles: Role[];  role: Role; setRole: (r: Role) => void; ids: string[]; setIds: (ids: string[]) => void; sites: Site[]; max: number;
}) {
  return (
    <>
      <label>
        Rôle
        <select value={role} disabled={roles.length < 2} onChange={(e) => setRole(e.target.value as Role)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
      </label>
      {ALL_SITES.includes(role) ? <p className="small muted">Ce rôle suit tous les sites.</p> : (
        <fieldset className="site-field"><legend>Sites ({ids.length} / {max})</legend><SiteChecks sites={sites} ids={ids} max={max} onChange={setIds} /></fieldset>
      )}
    </>
  );
}

export function ApproveDialog({ user, roles, sites, max, onClose, onDone }: Common & { user: AdminUser; onDone: (u: AdminUser) => void }) {
  const [role, setRole] = useState<Role>(user.role);
  const [ids, setIds] = useState<string[]>(onlyOne(sites));
  const { busy, error, send } = useSend(onClose);
  return (
    <Modal title={`Valider ${user.fullName}`} onClose={onClose}>
      <p className="muted small">{user.email} pourra se connecter tout de suite et recevra un e-mail.</p>
      <RoleAndSites {...{ roles, role, setRole, ids, setIds, sites, max }} />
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

export function InviteDialog({ roles, sites, max, onClose, onDone }: Common & { onDone: (r: InviteResult) => void }) {
  const [form, setForm] = useState({ fullName: "", email: "", language: "fr" });
  const [role, setRole] = useState<Role>("inspector");
  const [ids, setIds] = useState<string[]>(onlyOne(sites));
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
        <RoleAndSites {...{ roles, role, setRole, ids, setIds, sites, max }} />
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || form.fullName.trim().length < 2 || !form.email.includes("@")}>{busy ? "Envoi…" : "Inviter"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** L'e-mail ne peut pas partir : la personne qui invite transmet le code elle-même. */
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

/** Nom, adresse, langue, rôle et sites d'un compte. */
export function EditDialog({ user, self, roles, sites, kept, max, onClose, onDone }: Common & { user: AdminUser; self: boolean; kept: Site[]; onDone: (u: AdminUser) => void }) {
  const [form, setForm] = useState({ fullName: user.fullName, email: user.email, language: user.language });
  const [role, setRole] = useState<Role>(user.role);
  // Un ancien compte peut pointer vers un site désactivé : le serveur le refuserait.
  const [ids, setIds] = useState<string[]>(user.siteIds.filter((id) => sites.some((s) => s.id === id)));
  const { busy, error, send, clear } = useSend(onClose);
  const email = form.email.trim().toLowerCase();
  const moved = email !== user.email;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(async () => onDone(await usersApi.update(user.id, {
      fullName: form.fullName.trim(), language: form.language,
      ...(moved ? { email } : {}), ...(role !== user.role ? { role } : {}), ...(ALL_SITES.includes(role) ? {} : { siteIds: [...kept.map((s) => s.id), ...ids] }),
    })));
  };
  return (
    <Modal title={`Modifier ${user.fullName}`} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <label>Nom complet<input autoFocus maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
        <div className="two-fields">
          <label>Email<input type="email" maxLength={254} value={form.email} disabled={self || !user.can.email} onChange={(e) => { clear(); setForm({ ...form, email: e.target.value }); }} /></label>
          <label>
            Langue
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        </div>
        {self && <p className="small muted">Votre propre adresse se change dans <Link to="/account" className="link">Mon compte</Link>, avec un code de vérification. Votre rôle ne se change pas ici.</p>}
        {moved && <p className="notice">{user.fullName} se connectera avec <strong>{email || "…"}</strong>. Son mot de passe ne change pas.</p>}
        {!self && !user.can.email && <p className="small muted">Seul l'administrateur peut changer l'adresse.</p>}
        {!self && <RoleAndSites {...{ roles, role, setRole, ids, setIds, sites }} max={max - kept.length} />}
        <KeptSites kept={kept} />
        {role === "admin" && user.role !== "admin" && <p className="alert">Un administrateur peut tout modifier, y compris votre compte.</p>}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end keep-visible">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || form.fullName.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email)}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        </div>
      </form>
    </Modal>
  );
}

const many = (n: number, one: string, more: string) => `${n} ${n > 1 ? more : one}`;

/** Suppression définitive : ce qui disparaît, ce qui reste, et qui reprend le travail en cours. */
export function DeleteDialog({ user, onClose, onDone, onChange }: { user: AdminUser; onClose: () => void; onDone: () => void; onChange: (u: AdminUser) => void }) {
  const [d, setD] = useState<Departure | null>(null);
  const [failed, setFailed] = useState("");
  const [next, setNext] = useState("");
  const { busy, error, send } = useSend(onClose);
  useEffect(() => { usersApi.departure(user.id).then(setD).catch((e) => setFailed(e.message)); }, [user.id]);

  const work = d ? [d.actions && many(d.actions, "action à faire", "actions à faire"), d.inspections && many(d.inspections, "inspection prévue", "inspections prévues"),
    d.schedules && many(d.schedules, "inspection récurrente", "inspections récurrentes")].filter(Boolean).join(", ") : "";
  const blocked = !!d?.permits.length;
  const near = d?.successors.filter((s) => s.sameSites) ?? [], far = d?.successors.filter((s) => !s.sameSites) ?? [];
  const options = (l: Departure["successors"]) => l.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({ROLE_LABELS[s.role].toLowerCase()})</option>);

  return (
    <Modal title={`Supprimer ${user.fullName}`} onClose={onClose}>
      {failed && <div className="alert" role="alert">{failed}</div>}
      {!d ? !failed && <p className="muted">Chargement…</p> : blocked ? (
        <div className="alert" role="alert">
          <strong>Suppression impossible pour l'instant.</strong> {user.fullName} est responsable de {many(d.permits.length, "permis en cours", "permis en cours")}. Terminez-le{d.permits.length > 1 && "s"} ou annulez-le{d.permits.length > 1 && "s"} d'abord :
          <ul className="plain-list">{d.permits.map((p) => <li key={p.id}><Link to={`/permits/${p.id}`} className="link">{p.reference}</Link> · {p.title}</li>)}</ul>
        </div>
      ) : (
        <>
          <ul className="plain-list">
            <li>{user.email} ne pourra plus se connecter. L'adresse pourra servir à un nouveau compte.</li>
            <li>{d.reports > 0 ? `Son nom reste sur ${many(d.reports, "rapport", "rapports")} et sur ce qu'il a signé.` : "Son nom reste sur ce qu'il a signé."}</li>
            <li>Un rapport pas encore envoyé depuis son téléphone sera perdu.</li>
            {d.ppe > 0 && <li>{many(d.ppe, "EPI est encore à son nom", "EPI sont encore à son nom")} : pensez à {d.ppe > 1 ? "les" : "le"} récupérer.</li>}
          </ul>
          {work && (d.successors.length ? (
            <label>
              Qui reprend son travail ? ({work})
              <select value={next} onChange={(e) => setNext(e.target.value)}>
                <option value="">Choisir une personne</option>
                {near.length > 0 && <optgroup label="Sur les mêmes sites">{options(near)}</optgroup>}
                {far.length > 0 && <optgroup label="Sur d'autres sites">{options(far)}</optgroup>}
              </select>
            </label>
          ) : <div className="alert" role="alert">Il reste {work}, et personne d'autre ne peut le reprendre. Créez d'abord un autre compte.</div>)}
        </>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="row-end">
        <button className="btn ghost" onClick={onClose}>Annuler</button>
        {user.isActive && user.can.disable && <button className="btn outline" disabled={busy} title="Le compte reste, mais personne ne peut s'y connecter" onClick={() => send(async () => onChange(await usersApi.update(user.id, { isActive: false })))}>Désactiver plutôt</button>}
        {d && !blocked && <ConfirmButton label="Supprimer" confirm="Confirmer la suppression ?" className="btn outline danger-text" disabled={busy || (!!work && !next)}
          onConfirm={() => send(async () => { await usersApi.remove(user.id, next || undefined); onDone(); })} />}
      </div>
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
        {user.totpEnabled && user.can.totp && <ConfirmButton label="Téléphone perdu : retirer l'application d'authentification" disabled={busy}
          onConfirm={() => send(async () => { await usersApi.resetTotp(user.id); onChange({ ...user, totpEnabled: false }); onNotice("Application retirée"); })} />}
        {user.photo && <ConfirmButton label="Retirer sa photo de profil" disabled={busy} onConfirm={() => send(async () => { onChange(await usersApi.removePhoto(user.id)); onNotice("Photo retirée"); })} />}
        {!self && user.can.disable && (user.isActive
          ? <ConfirmButton label="Désactiver le compte" disabled={busy} onConfirm={() => send(async () => { onChange(await usersApi.update(user.id, { isActive: false })); onNotice("Compte désactivé"); })} />
          : <button className="btn outline" disabled={busy} onClick={() => send(async () => { onChange(await usersApi.update(user.id, { isActive: true })); onNotice("Compte réactivé"); })}>Réactiver le compte</button>)}
      </div>
    </Modal>
  );
}
