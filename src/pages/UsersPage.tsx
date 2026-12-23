import { useToast } from "../components/Toast";
import { useEffect, useState, type FormEvent } from "react";
import { SitesPicker } from "../components/SitesPicker";
import { ROLE_LABELS, settingsApi, usersApi, type Role, type User } from "../lib/api";
import { sitesApi, type Site } from "../lib/sites";

const ROLES = Object.keys(ROLE_LABELS) as Role[];
/** Ces rôles suivent tous les sites : pas besoin de leur en affecter. */
const ALL_SITES: Role[] = ["hse_manager", "viewer", "admin"];
const EMPTY = { fullName: "", email: "", password: "", role: "inspector" as Role };

export function UsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sites, setSites] = useState<Site[]>([]);
  const [max, setMax] = useState(4);
  const [editing, setEditing] = useState<User | null>(null);

  const load = () => usersApi.list().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    sitesApi.list().then(setSites).catch(() => undefined);
    settingsApi.get().then((s) => setMax(s.maxSitesPerUser)).catch(() => undefined);
  }, []);

  const changeMax = async (n: number) => {
    if (!Number.isInteger(n) || n < 1 || n > 50) return;
    setError("");
    try {
      setMax((await settingsApi.update({ maxSitesPerUser: n })).maxSitesPerUser);
      toast("Maximum enregistré", `${n} site(s) par personne`);
    } catch (err) { setError((err as Error).message); }
  };
  /** Sites encore actifs : un ancien compte peut pointer vers un site désactivé. */
  const activeSites = (u: User) => sites.filter((s) => u.siteIds.includes(s.id));

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await usersApi.create(form);
      toast("Compte créé", form.fullName);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible");
    } finally {
      setBusy(false);
    }
  };

  const update = async (u: User, patch: Partial<Pick<User, "role" | "isActive" | "siteIds">>) => {
    setError("");
    try {
      const updated = await usersApi.update(u.id, patch);
      setUsers((list) => list.map((x) => (x.id === u.id ? updated : x)));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible");
      return false;
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Utilisateurs</h1>
          <p className="muted">Comptes, rôles et sites où chacun travaille.</p>
        </div>
        <label className="max-sites">
          Sites maximum par personne
          <input type="number" min={1} max={50} value={max} onChange={(e) => setMax(Number(e.target.value))}
            onBlur={(e) => changeMax(Number(e.target.value))} />
        </label>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}

      <form className="card form-row" onSubmit={create}>
        <input placeholder="Nom complet" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <input placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input placeholder="Mot de passe (8+)" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
        <button className="btn primary" disabled={busy}>Ajouter</button>
      </form>

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Sites</th><th>Statut</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.fullName}</td>
                <td className="muted">{u.email}</td>
                <td>
                  <select value={u.role} onChange={(e) => update(u, { role: e.target.value as Role })}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </select>
                </td>
                <td>
                  {ALL_SITES.includes(u.role) ? <span className="muted small">Tous les sites</span> : (
                    <button className="site-cell" onClick={() => setEditing(u)} title="Modifier les sites">
                      {activeSites(u).length ? activeSites(u).map((s) => <span key={s.id} className="tag">{s.name}</span>) : <span className="late small">Aucun site</span>}
                      <span className="link small">Modifier</span>
                    </button>
                  )}
                </td>
                <td>
                  <button className={`pill ${u.isActive ? "ok" : "off"}`} onClick={() => update(u, { isActive: !u.isActive })}>
                    {u.isActive ? "Actif" : "Désactivé"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <SitesPicker name={editing.fullName} sites={sites} value={activeSites(editing).map((s) => s.id)} max={max} onClose={() => setEditing(null)}
          onSave={async (siteIds) => {
            if (await update(editing, { siteIds })) { toast("Sites enregistrés", editing.fullName); }
            setEditing(null);
          }} />
      )}
    </div>
  );
}
