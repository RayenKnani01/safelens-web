import { useEffect, useState } from "react";
import { ROLE_LABELS, type Role } from "../lib/api";
import { type AuditEntry, auditApi } from "../lib/extensions";

const ENTITIES: [string, string][] = [
  ["", "Tout"], ["auth", "Connexions"], ["incident", "Incidents"], ["action", "Actions"], ["inspection", "Inspections"],
  ["checklist", "Check-lists"], ["handover", "Passations"], ["user", "Utilisateurs"], ["assistant", "Assistant"],
];

export function AuditPage() {
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AuditEntry[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    auditApi.list({ entity, page }).then(setData).catch((e) => setError(e.message));
  }, [entity, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Journal d'audit</h1>
          <p className="muted">Toutes les modifications et connexions, horodatées. Les mots de passe ne sont jamais enregistrés.</p>
        </div>
      </div>
      <div className="tabs">
        {ENTITIES.map(([k, l]) => <button key={k} className={`tab ${entity === k ? "active" : ""}`} onClick={() => { setEntity(k); setPage(1); }}>{l}</button>)}
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="card table-wrap">
        {data === null ? <p className="muted">Chargement…</p> : data.items.length === 0 ? <p className="muted empty">Aucune entrée.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Détails</th><th>Résultat</th></tr></thead>
            <tbody>{data.items.map((e) => (
              <tr key={e.id}>
                <td className="nowrap">{new Date(e.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" })}</td>
                <td>{e.user?.fullName ?? "—"}{e.role && <div className="muted small">{ROLE_LABELS[e.role as Role] ?? e.role}</div>}</td>
                <td><code>{e.action}</code></td>
                <td className="small">{Object.entries(e.details).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") || <span className="muted">{e.path}</span>}</td>
                <td><span className={`pill ${e.status < 400 ? "p-verified" : "p-late"}`}>{e.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="row-inline">
          <button className="btn ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Précédent</button>
          <span className="muted">Page {page} / {pages}</span>
          <button className="btn ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant →</button>
        </div>
      )}
    </div>
  );
}
