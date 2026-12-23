import { useToast } from "../components/Toast";
import { useEffect, useState, type FormEvent } from "react";
import { ROLE_LABELS, usersApi, type Role, type User } from "../lib/api";

const ROLES = Object.keys(ROLE_LABELS) as Role[];
const EMPTY = { fullName: "", email: "", password: "", role: "inspector" as Role };

export function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => usersApi.list().then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const toast = useToast();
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

  const update = async (u: User, patch: Partial<Pick<User, "role" | "isActive">>) => {
    setError("");
    try {
      const updated = await usersApi.update(u.id, patch);
      setUsers((list) => list.map((x) => (x.id === u.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible");
    }
  };

  return (
    <div className="page">
      <h1>Utilisateurs</h1>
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
          <thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Statut</th></tr></thead>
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
                  <button className={`pill ${u.isActive ? "ok" : "off"}`} onClick={() => update(u, { isActive: !u.isActive })}>
                    {u.isActive ? "Actif" : "Désactivé"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
