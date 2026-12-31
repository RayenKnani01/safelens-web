import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { ALL_SITES, ApproveDialog, DeleteDialog, EditDialog, InviteCodeDialog, InviteDialog, keptSites, KeptSites, ManageDialog, RejectDialog } from "../components/AccountDialogs";
import { AccountSettings } from "../components/AccountSettings";
import { Avatar } from "../components/Avatar";
import { ConfirmButton } from "../components/Modal";
import { SitesPicker } from "../components/SitesPicker";
import { useToast } from "../components/Toast";
import { ROLE_LABELS, settingsApi, usersApi, type AccountStatus, type AdminUser, type AppSettings, type InviteResult, type Role, type UserRights } from "../lib/api";
import { useLive } from "../lib/live";
import { sitesApi, type Site } from "../lib/sites";

type Tab = AccountStatus | "settings";
type Open = { kind: "approve" | "reject" | "manage" | "sites" | "edit" | "delete"; user: AdminUser } | { kind: "invite" } | { kind: "code"; result: InviteResult } | null;

const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");

/** Demandes à valider, comptes et invitations. Chacun voit les comptes qu'il gère ; les réglages sont à l'administrateur. */
export function UsersPage() {
  const toast = useToast();
  const { user: me, setUser } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [rights, setRights] = useState<UserRights | null>(null);
  const admin = me?.role === "admin";
  const max = settings?.maxSitesPerUser ?? rights?.maxSitesPerUser ?? 4;
  const mail = settings?.mail ?? rights?.mail;
  const roles = rights?.roles ?? [];
  const mine = rights?.sites ? sites.filter((s) => rights.sites!.includes(s.id)) : sites;

  useEffect(() => {
    // Le nombre de demandes décide de l'onglet ouvert, une seule fois.
    usersApi.list().then((l) => { setUsers(l); setTab((t) => t ?? (l.some((u) => u.status === "pending") ? "pending" : "active")); }).catch((e) => setError(e.message));
    sitesApi.list().then(setSites).catch(() => undefined);
    usersApi.rights().then(setRights).catch((e) => setError(e.message));
    if (admin) settingsApi.get().then(setSettings).catch((e) => setError(e.message));
  }, [admin]);
  useLive(["users"], () => { usersApi.list().then(setUsers).catch(() => undefined); });
  useEffect(() => { window.dispatchEvent(new Event("safelens:accounts")); }, [users]);

  const put = (u: AdminUser) => {
    if (!u.can.edit) return setUsers((l) => (l ?? []).filter((x) => x.id !== u.id)); // parti sur un site que je ne gère pas
    setUsers((l) => (l ?? []).some((x) => x.id === u.id) ? l!.map((x) => (x.id === u.id ? u : x)) : [u, ...(l ?? [])]);
    if (me && u.id === me.id && u.photo !== me.photo) setUser({ ...me, photo: u.photo }); // la barre du haut suit
  };
  const act = async (fn: () => Promise<void>) => {
    setError("");
    try { await fn(); return true; } catch (e) { setError((e as Error).message); return false; }
  };
  /** Sites encore actifs : un ancien compte peut pointer vers un site désactivé. */
  const activeSites = (u: AdminUser) => sites.filter((s) => u.siteIds.includes(s.id));
  const update = (u: AdminUser, body: { role?: Role; siteIds?: string[] }) => act(async () => put(await usersApi.update(u.id, body)));
  const invited = (r: InviteResult) => {
    put(r.user);
    setTab("invited");
    if (r.code) setTimeout(() => setOpen({ kind: "code", result: r }));
    else if (r.sent) toast(mail === "console" ? "Invitation dans la fenêtre du serveur" : "Invitation envoyée", r.user.email);
    else setError(`L'e-mail n'a pas pu partir vers ${r.user.email}. Cliquez sur « Renvoyer » dans un instant.`);
  };
  const remove = (u: AdminUser) => act(async () => { await usersApi.remove(u.id); setUsers((l) => l!.filter((x) => x.id !== u.id)); toast("Supprimé", u.email); });

  const by = (s: AccountStatus) => (users ?? []).filter((u) => u.status === s);
  const shown = (s: AccountStatus) => {
    const k = q.trim().toLowerCase();
    return by(s).filter((u) => !k || `${u.fullName} ${u.email}`.toLowerCase().includes(k));
  };
  const tabs: [Tab, string][] = [
    ["pending", `Demandes (${by("pending").length})`], ["active", `Comptes (${by("active").length})`], ["invited", `Invitations (${by("invited").length})`],
    ...(by("rejected").length ? [["rejected", `Refusées (${by("rejected").length})`] as [Tab, string]] : []), ...(admin ? [["settings", "Réglages"] as [Tab, string]] : []),
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Utilisateurs</h1>
          <p className="muted">{admin ? "Demandes, comptes, rôles et sites où chacun travaille." : me?.role === "hse_manager" ? "Inspecteurs, superviseurs et direction : demandes, comptes et sites." : rights?.sites ? `Inspecteurs de vos sites : ${mine.map((s) => s.name).join(", ")}.` : "Inspecteurs de tous les sites."}</p>
        </div>
        <button className="btn primary" disabled={!rights} onClick={() => setOpen({ kind: "invite" })}>Inviter une personne</button>
      </div>
      {mail === "off" && tab !== "settings" && <div className="alert">Les e-mails ne sont pas configurés : personne ne peut demander de compte ni récupérer son mot de passe. {admin ? "Voir « Réglages »." : "Prévenez l'administrateur."}</div>}
      {error && <div className="alert" role="alert">{error}</div>}
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button>)}</div>

      {users === null ? !error && <p className="muted">Chargement…</p> : (
        <>
          {(tab === "pending" || tab === "rejected") && (by(tab).length === 0 ? <div className="card empty">Aucune demande en attente.</div> : (
            <div className="grid-cards">
              {by(tab).map((u) => (
                <div key={u.id} className="card request-card">
                  <div className="request-who">
                    <Avatar name={u.fullName} photo={u.photo} />
                    <div><strong>{u.fullName}</strong><div className="muted small">{u.email} · adresse vérifiée</div></div>
                  </div>
                  <div className="small">Souhaite être <strong>{ROLE_LABELS[u.role].toLowerCase()}</strong> · {day(u.createdAt)}</div>
                  {u.requestNote && <blockquote>{u.requestNote}</blockquote>}
                  <div className="row-end">
                    {tab === "pending" ? <button className="btn ghost" onClick={() => setOpen({ kind: "reject", user: u })}>Refuser</button>
                      : u.can.remove && <ConfirmButton label="Supprimer" className="btn ghost" onConfirm={() => remove(u)} />}
                    <button className="btn primary" onClick={() => setOpen({ kind: "approve", user: u })}>{tab === "pending" ? "Valider" : "Valider quand même"}</button>
                  </div>
                </div>
              ))}
            </div>
          ))}

          {tab === "active" && (
            <>
              <input type="search" aria-label="Chercher un compte" placeholder="Chercher un nom ou un email" value={q} onChange={(e) => setQ(e.target.value)} />
              <div className="card table-wrap">
                <table>
                  <thead><tr><th>Nom</th><th>Rôle</th><th>Sites</th><th>Dernière connexion</th><th>Statut</th><th /></tr></thead>
                  <tbody>
                    {shown("active").map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div className="request-who">
                            <Avatar name={u.fullName} photo={u.photo} />
                            <div><strong>{u.fullName}</strong><div className="muted small">{u.email}</div></div>
                          </div>
                        </td>
                        <td>
                          {roles.length < 2 ? ROLE_LABELS[u.role] : (
                            <select aria-label={`Rôle de ${u.fullName}`} value={u.role} disabled={u.id === me?.id} onChange={(e) => update(u, { role: e.target.value as Role })}>
                              {roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                            </select>
                          )}
                        </td>
                        <td>
                          {ALL_SITES.includes(u.role) ? <span className="muted small">Tous les sites</span> : (
                            <button className="site-cell" onClick={() => setOpen({ kind: "sites", user: u })} title="Modifier les sites">
                              {activeSites(u).length ? activeSites(u).map((s) => <span key={s.id} className="tag">{s.name}</span>) : <span className="late small">Aucun site</span>}
                              <span className="link small">Modifier</span>
                            </button>
                          )}
                        </td>
                        <td className="small nowrap">{u.lastLoginAt ? day(u.lastLoginAt) : <span className="muted">Jamais</span>}</td>
                        <td>
                          {u.lockedUntil ? <span className="pill p-late">Bloqué</span> : u.isActive ? <span className="pill p-verified">Actif</span> : <span className="pill off">Désactivé</span>}
                        </td>
                        <td>
                          <div className="user-actions">
                            <button className="btn outline small" onClick={() => setOpen({ kind: "edit", user: u })}>Modifier</button>
                            <button className="btn outline small" title="Connexion, appareils, activation" onClick={() => setOpen({ kind: "manage", user: u })}>Accès</button>
                            {u.can.remove && <button className="btn ghost small danger-text" onClick={() => setOpen({ kind: "delete", user: u })}>Supprimer</button>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {shown("active").length === 0 && <p className="empty">{q ? "Aucun compte trouvé." : "Aucun compte à gérer pour le moment."}</p>}
              </div>
            </>
          )}

          {tab === "invited" && (by("invited").length === 0 ? <div className="card empty">Aucune invitation en attente.</div> : (
            <div className="card table-wrap">
              <table>
                <thead><tr><th>Nom</th><th>Rôle</th><th>Invité le</th><th /></tr></thead>
                <tbody>
                  {by("invited").map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.fullName}</strong><div className="muted small">{u.email}</div></td>
                      <td>{ROLE_LABELS[u.role]}</td>
                      <td className="small nowrap">{day(u.createdAt)}</td>
                      <td>
                        <div className="row-end">
                          <button className="btn outline small" title="L'ancien code ne marchera plus" onClick={() => act(async () => invited(await usersApi.reinvite(u.id)))}>Renvoyer un code</button>
                          {u.can.remove && <ConfirmButton label="Annuler" confirm="Annuler l'invitation ?" className="btn ghost small" onConfirm={() => remove(u)} />}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {tab === "settings" && settings && <AccountSettings settings={settings} onChange={setSettings} />}
        </>
      )}

      {open?.kind === "approve" && <ApproveDialog user={open.user} roles={roles} sites={mine} max={max} onClose={() => setOpen(null)} onDone={(u) => { put(u); toast("Compte validé", u.fullName); }} />}
      {open?.kind === "reject" && <RejectDialog user={open.user} onClose={() => setOpen(null)} onDone={(u) => { put(u); toast("Demande refusée", u.fullName); }} />}
      {open?.kind === "invite" && <InviteDialog roles={roles} sites={mine} max={max} onClose={() => setOpen(null)} onDone={invited} />}
      {open?.kind === "code" && <InviteCodeDialog result={open.result} onClose={() => setOpen(null)} />}
      {open?.kind === "manage" && <ManageDialog user={open.user} self={open.user.id === me?.id} onClose={() => setOpen(null)} onChange={put} onNotice={(t) => toast(t, open.user.fullName)} />}
      {open?.kind === "edit" && <EditDialog user={open.user} self={open.user.id === me?.id} roles={roles} sites={mine} kept={keptSites(open.user, mine, sites)} max={max} onClose={() => setOpen(null)} onDone={(u) => { put(u); toast("Compte modifié", u.fullName); }} />}
      {open?.kind === "delete" && <DeleteDialog user={open.user} onClose={() => setOpen(null)} onChange={(u) => { put(u); toast("Compte désactivé", u.fullName); }}
        onDone={() => { setUsers((l) => l!.filter((x) => x.id !== open.user.id)); toast("Compte supprimé", open.user.fullName); }} />}
      {open?.kind === "sites" && (
        <SitesPicker name={open.user.fullName} sites={mine} value={activeSites(open.user).map((s) => s.id).filter((s) => mine.some((x) => x.id === s))}
          max={max - keptSites(open.user, mine, sites).length} note={<KeptSites kept={keptSites(open.user, mine, sites)} />} onClose={() => setOpen(null)}
          onSave={async (ids) => { const siteIds = [...keptSites(open.user, mine, sites).map((s) => s.id), ...ids]; if (await update(open.user, { siteIds })) toast("Sites enregistrés", open.user.fullName); setOpen(null); }} />
      )}
    </div>
  );
}
