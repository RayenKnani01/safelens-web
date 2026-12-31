import { useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link } from "react-router-dom";
import { ACTION_STATUS_LABELS, actionsApi, type CorrectiveAction, formatDay } from "../lib/actions";

const FILTERS: { key: string; label: string }[] = [
  { key: "", label: "Toutes" },
  { key: "overdue", label: "En retard" },
  { key: "done", label: "À vérifier" },
  { key: "open", label: "À faire" },
  { key: "verified", label: "Vérifiées" },
];

export function ActionsPage() {
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<CorrectiveAction[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setItems(null);
    actionsApi.list({ scope: "all", status: status || undefined }).then(setItems).catch((e) => setError(e.message));
  }, [status]);
  useLive(["actions"], () => { actionsApi.list({ scope: "all", status: status || undefined }).then(setItems).catch(() => undefined); });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Actions correctives</h1>
          <p className="muted">Suivi des actions assignées après validation des incidents.</p>
        </div>
      </div>
      <div className="tabs">
        {FILTERS.map((f) => (
          <button key={f.key} className={`tab ${status === f.key ? "active" : ""}`} onClick={() => setStatus(f.key)}>{f.label}</button>
        ))}
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="card table-wrap">
        {items === null ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted empty">Aucune action.</p> : (
          <table>
            <thead><tr><th>Action</th><th>Incident</th><th>Responsable</th><th>Échéance</th><th>Statut</th></tr></thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>{a.fromAi && <span className="ai-tag">✦</span>}{a.title}</td>
                  <td><Link className="title-link" to={`/incidents/${a.incident.id}`}>{a.incident.reference}</Link>
                    <div className="muted small">{a.incident.siteName ?? a.incident.place}</div></td>
                  <td>{a.assignee?.fullName ?? "—"}</td>
                  <td className={a.overdue ? "late" : ""}>{formatDay(a.dueDate)}</td>
                  <td><span className={`pill p-${a.overdue ? "late" : a.status}`}>{a.overdue ? "En retard" : ACTION_STATUS_LABELS[a.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
