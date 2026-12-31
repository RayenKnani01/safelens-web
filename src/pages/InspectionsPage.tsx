import { AssigneeOptions } from "../components/AssigneeOptions";
import { useLive } from "../lib/live";
import { useToast } from "../components/Toast";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { actionsApi, type Assignee, formatDay } from "../lib/actions";
import { apiBlobUrl } from "../lib/api";
import { type Checklist, type Inspection, inspectionsApi, type Schedule, SEVERITY_LABELS, type Severity, WEEKDAYS } from "../lib/extensions";
import { type Site, sitesApi } from "../lib/sites";

const FILTERS = [
  { key: "", label: "Toutes" }, { key: "planned", label: "Planifiées" }, { key: "overdue", label: "En retard" }, { key: "done", label: "Réalisées" },
];
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

export function InspectionsPage() {
  const { user } = useAuth();
  const canPlan = user?.role !== "viewer";
  const canEdit = user?.role === "hse_manager" || user?.role === "admin";
  const [tab, setTab] = useState<"list" | "schedules" | "checklists">("list");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<Inspection[] | null>(null);
  const [lists, setLists] = useState<Checklist[]>([]);
  const [people, setPeople] = useState<Assignee[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [open, setOpen] = useState<Inspection | null>(null);
  const [error, setError] = useState("");

  const load = () => inspectionsApi.list({ scope: "all", status }).then(setItems).catch((e) => setError(e.message));
  useEffect(() => { setItems(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive(["inspections"], load);
  const loadLists = () => inspectionsApi.checklists(canEdit).then(setLists).catch((e) => setError(e.message));
  useEffect(() => {
    loadLists();
    sitesApi.list().then(setSites).catch(() => {});
    if (canPlan) actionsApi.assignees().then((p) => setPeople(p.filter((x) => x.role === "inspector" || x.role === "supervisor"))).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Inspections</h1>
          <p className="muted">Inspections planifiées sur check-lists. Chaque point non conforme ouvre un incident.</p>
        </div>
      </div>
      <div className="tabs">
        <button className={`tab ${tab === "list" ? "active" : ""}`} onClick={() => setTab("list")}>Planning</button>
        <button className={`tab ${tab === "schedules" ? "active" : ""}`} onClick={() => setTab("schedules")}>Récurrences</button>
        <button className={`tab ${tab === "checklists" ? "active" : ""}`} onClick={() => setTab("checklists")}>Check-lists</button>
      </div>
      {error && <div className="alert">{error}</div>}

      {tab === "list" && <>
        {canPlan && <PlanForm lists={lists.filter((l) => l.active)} people={people} sites={sites} onDone={load} onError={setError} />}
        <div className="tabs">
          {FILTERS.map((f) => <button key={f.key} className={`tab ${status === f.key ? "active" : ""}`} onClick={() => setStatus(f.key)}>{f.label}</button>)}
        </div>
        <div className="card table-wrap">
          {items === null ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted empty">Aucune inspection.</p> : (
            <table>
              <thead><tr><th>Check-list</th><th>Site</th><th>Inspecteur</th><th>Échéance</th><th>Résultat</th></tr></thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="clickable" onClick={() => setOpen(i)}>
                    <td><strong>{i.title}</strong>
                      {i.spontaneous && <span className="tag">spontanée</span>}
                      {i.scheduleId && <span className="tag" title="Créée par une récurrence">↻</span>}</td>
                    <td>{i.siteName ?? "—"}</td>
                    <td>{i.assignee?.fullName ?? "—"}</td>
                    <td className={i.overdue ? "late" : ""}>{formatDay(i.dueDate)}</td>
                    <td>{i.status === "done"
                      ? <><span className={`pill ${i.nonConformities ? "p-late" : "p-verified"}`}>{i.score ?? "—"} %</span>{i.nonConformities > 0 && <span className="muted small"> · {i.nonConformities} écart(s)</span>}</>
                      : <span className={`pill p-${i.overdue ? "late" : "open"}`}>{i.overdue ? "En retard" : "Planifiée"}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {open && <InspectionDetail item={open} onClose={() => setOpen(null)} />}
      </>}

      {tab === "schedules" && <SchedulesTab canPlan={canPlan} lists={lists.filter((l) => l.active)} people={people} sites={sites} onError={setError} />}

      {tab === "checklists" && <>
        {canEdit && <ChecklistEditor onSaved={loadLists} onError={setError} />}
        <div className="grid-cards">
          {lists.map((c) => (
            <div key={c.id} className={`card ${c.active ? "" : "faded"}`}>
              <h3>{c.name} {!c.active && <span className="muted small">(désactivée)</span>}</h3>
              {c.description && <p className="muted small">{c.description}</p>}
              <ol className="check-items">{c.items.map((i) => <li key={i.key}>{i.text} <span className={`sev sev-${i.severity}`}>{SEVERITY_LABELS[i.severity]}</span></li>)}</ol>
              {canEdit && (
                <button className="btn ghost" onClick={() => inspectionsApi.updateChecklist(c.id, { name: c.name, description: c.description, items: c.items, active: !c.active }).then(loadLists).catch((e) => setError(e.message))}>
                  {c.active ? "Désactiver" : "Réactiver"}
                </button>
              )}
            </div>
          ))}
        </div>
      </>}
    </div>
  );
}

function PlanForm({ lists, people, sites, onDone, onError }: { lists: Checklist[]; people: Assignee[]; sites: Site[]; onDone: () => void; onError: (m: string) => void }) {
  const [templateId, setTemplate] = useState("");
  const [assigneeId, setAssignee] = useState("");
  const [siteId, setSite] = useState("");
  const toast = useToast();
  const [dueDate, setDue] = useState(tomorrow());
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await inspectionsApi.plan({ templateId, assigneeId, dueDate, siteId: siteId || undefined });
      setTemplate(""); setAssignee(""); onDone();
      toast("Inspection planifiée", "L’inspecteur est prévenu dans l’application.");
    } catch (err) { onError((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="card form-row" onSubmit={submit}>
      <select required value={templateId} onChange={(e) => setTemplate(e.target.value)}>
        <option value="">Check-list…</option>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
      <select value={siteId} onChange={(e) => setSite(e.target.value)}>
        <option value="">Site (facultatif)</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select required value={assigneeId} onChange={(e) => setAssignee(e.target.value)}>
        <option value="">Inspecteur…</option><AssigneeOptions people={people} siteId={siteId} />
      </select>
      <input type="date" required min={new Date().toISOString().slice(0, 10)} value={dueDate} onChange={(e) => setDue(e.target.value)} />
      <button className="btn primary" disabled={busy}>Planifier</button>
    </form>
  );
}

function InspectionDetail({ item, onClose }: { item: Inspection; onClose: () => void }) {
  const answer = (key: string) => item.answers.find((a) => a.key === key);
  const VAL: Record<string, string> = { ok: "Conforme", nok: "Non conforme", na: "N/A" };
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal card" onClick={(e) => e.stopPropagation()}>
        <div className="page-head"><h2>{item.title}</h2><button className="btn ghost" onClick={onClose}>Fermer</button></div>
        <p className="muted">{item.siteName ?? "Sans site"} · {item.assignee?.fullName} · échéance {formatDay(item.dueDate)}
          {item.completedAt && <> · réalisée le {formatDay(item.completedAt)}</>}</p>
        <table>
          <tbody>{item.items.map((i) => {
            const a = answer(i.key);
            return (
              <tr key={i.key}>
                <td>{i.text}{a?.comment && <div className="muted small">{a.comment}</div>}
                  {item.photos.filter((p) => p.itemKey === i.key).map((p) => <Photo key={p.id} url={p.url} />)}</td>
                <td>{a ? <span className={`pill p-${a.value === "nok" ? "late" : a.value === "ok" ? "verified" : "open"}`}>{VAL[a.value]}</span> : "—"}</td>
              </tr>
            );
          })}</tbody>
        </table>
        {item.note && <p><strong>Note :</strong> {item.note}</p>}
        {item.incidentIds.length > 0 && (
          <p>Incidents ouverts : {item.incidentIds.map((id, n) => <Link key={id} className="title-link" to={`/incidents/${id}`}>#{n + 1} </Link>)}</p>
        )}
      </div>
    </div>
  );
}

function ChecklistEditor({ onSaved, onError }: { onSaved: () => void; onError: (m: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [rows, setRows] = useState<{ text: string; severity: Severity }[]>([{ text: "", severity: "medium" }]);
  const set = (n: number, patch: Partial<{ text: string; severity: Severity }>) => setRows(rows.map((r, i) => (i === n ? { ...r, ...patch } : r)));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await inspectionsApi.createChecklist({ name, items: rows.filter((r) => r.text.trim()) });
      setName(""); setRows([{ text: "", severity: "medium" }]); onSaved();
      toast("Check-list enregistrée", name);
    } catch (err) { onError((err as Error).message); }
  };
  return (
    <form className="card checklist-editor" onSubmit={save}>
      <h3>Nouvelle check-list</h3>
      <input required placeholder="Nom (ex. Espace confiné)" value={name} onChange={(e) => setName(e.target.value)} />
      {rows.map((r, n) => (
        <div key={n} className="row-inline">
          <input placeholder={`Point ${n + 1}`} value={r.text} onChange={(e) => set(n, { text: e.target.value })} />
          <select value={r.severity} onChange={(e) => set(n, { severity: e.target.value as Severity })}>
            {Object.entries(SEVERITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      ))}
      <div className="row-inline">
        <button type="button" className="btn ghost" onClick={() => setRows([...rows, { text: "", severity: "medium" }])}>+ Point</button>
        <button className="btn primary" disabled={!name.trim() || !rows.some((r) => r.text.trim())}>Enregistrer</button>
      </div>
    </form>
  );
}

function Photo({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let u = ""; apiBlobUrl(url).then((x) => { u = x; setSrc(x); }).catch(() => {}); return () => { if (u) URL.revokeObjectURL(u); }; }, [url]);
  return src ? <a href={src} target="_blank" rel="noreferrer"><img className="nok-photo" src={src} alt="Photo de l'écart" /></a> : null;
}

function SchedulesTab({ canPlan, lists, people, sites, onError }: {
  canPlan: boolean; lists: Checklist[]; people: Assignee[]; sites: Site[]; onError: (m: string) => void;
}) {
  const [items, setItems] = useState<Schedule[] | null>(null);
  const [templateId, setTemplate] = useState("");
  const [assigneeId, setAssignee] = useState("");
  const [siteId, setSite] = useState("");
  const [frequency, setFrequency] = useState<"weekly" | "monthly">("weekly");
  const [weekday, setWeekday] = useState(1);
  const toast = useToast();
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [busy, setBusy] = useState(false);
  const load = () => inspectionsApi.schedules().then(setItems).catch((e) => onError(e.message));
  useEffect(() => { if (canPlan) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLive(["inspections"], () => { if (canPlan) load(); });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await inspectionsApi.createSchedule({ templateId, assigneeId, siteId: siteId || undefined, frequency,
        ...(frequency === "weekly" ? { weekday } : { dayOfMonth }) });
      setTemplate(""); setAssignee(""); load();
      toast("Récurrence créée");
    } catch (err) { onError((err as Error).message); } finally { setBusy(false); }
  };
  const rule = (s: Schedule) => s.frequency === "weekly" ? `Chaque ${WEEKDAYS[s.weekday - 1]}` : `Le ${s.dayOfMonth} de chaque mois`;

  if (!canPlan) return <p className="muted">Réservé aux superviseurs et responsables HSE.</p>;
  return <>
    <form className="card form-row" onSubmit={submit}>
      <select required value={templateId} onChange={(e) => setTemplate(e.target.value)}>
        <option value="">Check-list…</option>{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
      <select value={siteId} onChange={(e) => setSite(e.target.value)}>
        <option value="">Site (facultatif)</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select required value={assigneeId} onChange={(e) => setAssignee(e.target.value)}>
        <option value="">Inspecteur…</option><AssigneeOptions people={people} siteId={siteId} />
      </select>
      <select value={frequency} onChange={(e) => setFrequency(e.target.value as "weekly" | "monthly")}>
        <option value="weekly">Chaque semaine</option><option value="monthly">Chaque mois</option>
      </select>
      {frequency === "weekly"
        ? <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>{WEEKDAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
        : <select value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))}>
            {Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>le {i + 1}</option>)}</select>}
      <button className="btn primary" disabled={busy}>Créer la récurrence</button>
    </form>
    <p className="muted small">Les inspections des 7 prochains jours sont créées d'avance. L'inspecteur reçoit un rappel la veille ; après 2 jours de retard, vous et le responsable HSE êtes prévenus.</p>
    <div className="card table-wrap">
      {items === null ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted empty">Aucune récurrence.</p> : (
        <table>
          <thead><tr><th>Check-list</th><th>Site</th><th>Inspecteur</th><th>Fréquence</th><th>Prochaine</th><th></th></tr></thead>
          <tbody>{items.map((s) => (
            <tr key={s.id} className={s.active ? "" : "faded"}>
              <td><strong>{s.title}</strong></td>
              <td>{s.siteName ?? "—"}</td>
              <td>{s.assignee?.fullName ?? "—"}</td>
              <td>{rule(s)}</td>
              <td>{s.nextDueDate ? formatDay(s.nextDueDate) : "—"}</td>
              <td><button className="btn ghost" onClick={() => inspectionsApi.setScheduleActive(s.id, !s.active).then(load).catch((e) => onError(e.message))}>
                {s.active ? "Suspendre" : "Reprendre"}</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  </>;
}
