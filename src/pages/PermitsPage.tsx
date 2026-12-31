import { useCallback, useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { PermitFormDialog } from "../components/PermitDialogs";
import { useToast } from "../components/Toast";
import { PERMIT_STATUS, PERMIT_TYPES, permitsApi, spanOf, timeLeft, type Permit } from "../lib/permits";
import { sitesApi, whereOf, type Site } from "../lib/sites";
import { HAZARD_ICONS, spanText, titleOf } from "../lib/weather";

/** Ce que la personne connectée doit faire sur ce permis, s'il y a quelque chose. */
const todo = (p: Permit) => (p.can.approve ? "À signer" : p.can.close ? "Zone à vérifier" : p.can.resume ? "Reprise à décider" : p.can.start ? "À commencer" : "");
const edge = (p: Permit) => (p.status === "active" ? "active" : ["suspended", "expired"].includes(p.status) ? "stopped" : p.status === "approved" ? "ready" : "waiting");

function PermitCard({ p, now }: { p: Permit; now: number }) {
  const [label, tone] = PERMIT_STATUS[p.status];
  const start = new Date(p.startAt).getTime(), end = new Date(p.endAt).getTime();
  const part = Math.min(1, Math.max(0, (now - start) / (end - start)));
  return (
    <Link to={`/permits/${p.id}`} className={`card permit-card ${edge(p)}`}>
      <div className="permit-top">
        <span className="permit-icon" aria-hidden="true">{PERMIT_TYPES[p.type].icon}</span>
        <div><strong>{p.title}</strong><span className="muted small">{p.reference} · {PERMIT_TYPES[p.type].label}</span></div>
      </div>
      <div className="small">{p.siteName ?? "Site"} · {whereOf(p)}</div>
      <div className={`span-bar ${part >= 1 ? "over" : end - now < 1_800_000 ? "short" : ""}`}><i style={{ width: `${part * 100}%` }} /></div>
      <div className="permit-foot small"><span className="muted">{spanOf(p)}</span><strong className={part >= 1 ? "late" : ""}>{timeLeft(p, now)}</strong></div>
      {p.weather.length > 0 && <div className={`wx-tag l${p.weather[0].effect === "stop" ? 3 : 2}`}>{HAZARD_ICONS[p.weather[0].hazard]} {titleOf(p.weather[0])} {spanText(p.weather[0].from, p.weather[0].to)}</div>}
      <div className="permit-foot"><span className={`pill ${tone}`}>{label}</span>{todo(p) ? <span className="link small">{todo(p)} →</span> : <span className="muted small">{p.holder?.fullName}</span>}</div>
    </Link>
  );
}

export function PermitsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const copy = (useLocation().state as { copy?: Permit } | null)?.copy ?? null;
  const [tab, setTab] = useState<"open" | "done">("open");
  const [items, setItems] = useState<Permit[] | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState("");
  const [asking, setAsking] = useState(!!copy);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState("");
  const canAsk = user?.role === "supervisor" || user?.role === "hse_manager";

  const load = useCallback(() => { permitsApi.list(tab).then((l) => { setItems(l); setNow(Date.now()); setError(""); }).catch((e) => setError(e.message)); }, [tab]);
  // L'état d'un permis change sans nous : relecture toutes les 30 secondes.
  useEffect(() => { setItems(null); load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  useLive(["permits"], load);
  useEffect(() => { sitesApi.list().then(setSites).catch(() => undefined); }, []);

  const shown = (items ?? []).filter((p) => !siteId || p.siteId === siteId);
  const mine = shown.filter((p) => todo(p));
  const rest = shown.filter((p) => !todo(p));
  const groups: [string, Permit[]][] = [
    ["À faire par vous", mine],
    ["Travaux arrêtés", rest.filter((p) => ["suspended", "expired"].includes(p.status))],
    ["Travaux en cours", rest.filter((p) => p.status === "active")],
    ["Accordés, pas encore commencés", rest.filter((p) => p.status === "approved")],
    ["En attente d'une autre personne", rest.filter((p) => ["requested", "hse_review", "handed_back"].includes(p.status))],
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Permis de travail</h1><p className="muted">Aucun travail dangereux ne commence sans précautions confirmées et signature.</p></div>
        {canAsk && <button className="btn primary" onClick={() => setAsking(true)}>Demander un permis</button>}
      </div>
      <div className="permit-foot">
        <div className="tabs">
          <button className={`tab ${tab === "open" ? "active" : ""}`} onClick={() => setTab("open")}>En cours</button>
          <button className={`tab ${tab === "done" ? "active" : ""}`} onClick={() => setTab("done")}>Terminés</button>
        </div>
        <select aria-label="Filtrer par site" value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">Tous les sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {items === null ? !error && <p className="muted">Chargement…</p> : shown.length === 0 ? <div className="card empty">{tab === "open" ? "Aucun permis en cours." : "Aucun permis terminé."}</div>
        : tab === "open" ? groups.filter(([, l]) => l.length).map(([title, l]) => (
          <section key={title}>
            <h2 className="section-title">{title} <span className="count">{l.length}</span></h2>
            <div className="grid-cards">{l.map((p) => <PermitCard key={p.id} p={p} now={now} />)}</div>
          </section>
        )) : (
          <div className="card table-wrap">
            <table>
              <thead><tr><th>Permis</th><th>Type</th><th>Site</th><th>Horaires</th><th>Responsable</th><th>Fin</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="clickable" onClick={() => navigate(`/permits/${p.id}`)}>
                    <td><Link to={`/permits/${p.id}`} onClick={(e) => e.stopPropagation()}><strong>{p.title}</strong></Link><div className="muted small">{p.reference}</div></td>
                    <td>{PERMIT_TYPES[p.type].label}</td><td>{p.siteName ?? "—"}<div className="muted small">{whereOf(p)}</div></td>
                    <td className="small nowrap">{spanOf(p)}</td><td>{p.holder?.fullName ?? "—"}</td><td><span className={`pill ${PERMIT_STATUS[p.status][1]}`}>{PERMIT_STATUS[p.status][0]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      {asking && <PermitFormDialog sites={sites} copy={copy} onClose={() => { setAsking(false); navigate("/permits", { replace: true }); }}
        onDone={(p) => { toast("Permis demandé", p.reference); navigate(`/permits/${p.id}`); }} />}
    </div>
  );
}
