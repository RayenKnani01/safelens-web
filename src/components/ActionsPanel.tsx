import { AssigneeOptions } from "./AssigneeOptions";
import { useLive } from "../lib/live";
import { useToast } from "./Toast";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { apiBlobUrl } from "../lib/api";
import {
  ACTION_EVENT_LABELS, ACTION_STATUS_LABELS, actionsApi, type Assignee, type CorrectiveAction, formatDay, isoDay,
} from "../lib/actions";
import type { Incident } from "../lib/incidents";

const MANAGERS = ["supervisor", "hse_manager"];
const ACTIONABLE = ["approved", "actions_in_progress", "verification"];

/** Actions correctives d'un incident : assigner (suggestions de l'IA), suivre, vérifier la preuve. */
export function ActionsPanel({ incident, onChange }: { incident: Incident; onChange: () => void }) {
  const { user } = useAuth();
  const [actions, setActions] = useState<CorrectiveAction[] | null>(null);
  const [people, setPeople] = useState<Assignee[]>([]);
  const [form, setForm] = useState<{ title: string; assigneeId: string; dueDate: string; fromAi: boolean } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const manager = !!user && MANAGERS.includes(user.role);
  const canAdd = manager && ACTIONABLE.includes(incident.status);

  const load = useCallback(() => {
    actionsApi.forIncident(incident.id).then(setActions).catch((e) => setError(e.message));
  }, [incident.id]);
  useEffect(load, [load]);
  useLive(["actions"], load);
  useEffect(() => { if (canAdd) actionsApi.assignees().then(setPeople).catch(() => undefined); }, [canAdd]);

  const suggested: string[] = ((incident.aiDraft?.proposal?.actions as string[] | undefined) ?? [])
    .filter((s) => !actions?.some((a) => a.title === s));

  const open = (title = "", fromAi = false) => setForm({
    title, fromAi, assigneeId: incident.reporter?.id ?? "", dueDate: isoDay(new Date(Date.now() + 7 * 86_400_000)),
  });

  const toast = useToast();
  const save = async () => {
    if (!form) return;
    setBusy(true);
    setError("");
    try {
      await actionsApi.create(incident.id, form);
      toast("Action assignée", form.title);
      setForm(null);
      load();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (a: CorrectiveAction, accepted: boolean) => {
    const comment = accepted ? undefined : window.prompt("Qu'est-ce qui reste à faire ?")?.trim();
    if (!accepted && !comment) return;
    setBusy(true);
    setError("");
    try {
      await actionsApi.verify(a.id, accepted, comment);
      load();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card actions-card">
      <div className="card-head">
        <h2>Actions correctives</h2>
        {canAdd && !form && <button className="btn outline" onClick={() => open()}>+ Ajouter</button>}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}

      {canAdd && !form && suggested.length > 0 && (
        <div className="ai-suggest">
          <span className="muted small">Proposées par l'IA :</span>
          {suggested.map((s) => (
            <button key={s} className="chip chip-ai" onClick={() => open(s, true)}>✦ {s}</button>
          ))}
        </div>
      )}

      {form && (
        <form className="action-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <label>Action
            <input value={form.title} autoFocus required minLength={3} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </label>
          <div className="form-row">
            <label>Responsable
              <select value={form.assigneeId} required onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}>
                <option value="">Choisir…</option>
                <AssigneeOptions people={people} siteId={incident.siteId} />
              </select>
            </label>
            <label>Échéance
              <input type="date" value={form.dueDate} min={isoDay(new Date())} required onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </label>
          </div>
          <div className="row-end">
            <button type="button" className="btn ghost" onClick={() => setForm(null)}>Annuler</button>
            <button className="btn primary" disabled={busy || form.title.trim().length < 3 || !form.assigneeId}>Assigner</button>
          </div>
        </form>
      )}

      {actions === null ? <p className="muted">Chargement…</p> : actions.length === 0 ? (
        <p className="muted">{ACTIONABLE.includes(incident.status) || incident.status === "closed"
          ? "Aucune action assignée."
          : "Les actions s'ajoutent une fois le rapport validé."}</p>
      ) : (
        <ul className="action-list">
          {actions.map((a) => <ActionItem key={a.id} a={a} busy={busy} onVerify={verify} />)}
        </ul>
      )}
    </section>
  );
}

function ActionItem({ a, busy, onVerify }: { a: CorrectiveAction; busy: boolean; onVerify: (a: CorrectiveAction, ok: boolean) => void }) {
  const [proof, setProof] = useState<string | null>(null);
  useEffect(() => {
    if (!a.proofUrl) return;
    let url = "";
    apiBlobUrl(a.proofUrl).then((u) => { url = u; setProof(u); }).catch(() => undefined);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [a.proofUrl, a.completedAt]);
  const last = a.history[a.history.length - 1];

  return (
    <li className={`action-item a-${a.overdue ? "late" : a.status}`}>
      <div className="action-main">
        <div className="action-title">
          {a.fromAi && <span className="ai-tag" title="Proposée par l'IA">✦</span>}{a.title}
        </div>
        <div className="muted small">
          {a.assignee?.fullName ?? "—"} · échéance {formatDay(a.dueDate)}
          {a.overdue && <strong className="late"> · en retard</strong>}
        </div>
        {a.completionNote && <div className="small">« {a.completionNote} »</div>}
        {last?.event === "rejected" && a.status === "open" && <div className="small late">À reprendre : {last.comment}</div>}
        {a.status !== "open" && last && <div className="muted small">{ACTION_EVENT_LABELS[last.event]} par {last.by?.fullName} le {formatDay(last.at)}</div>}
      </div>
      {proof && <a href={proof} target="_blank" rel="noreferrer"><img className="proof" src={proof} alt="Preuve" /></a>}
      <div className="action-side">
        <span className={`pill p-${a.overdue ? "late" : a.status}`}>{a.overdue ? "En retard" : ACTION_STATUS_LABELS[a.status]}</span>
        {a.canVerify && (
          <div className="action-btns">
            <button className="btn outline small-btn" disabled={busy} onClick={() => onVerify(a, false)}>À reprendre</button>
            <button className="btn primary small-btn" disabled={busy} onClick={() => onVerify(a, true)}>Valider</button>
          </div>
        )}
      </div>
    </li>
  );
}
