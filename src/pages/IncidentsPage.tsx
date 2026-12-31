import { useAuth } from "../auth/AuthContext";
import { useLive } from "../lib/live";
import { useEffect, useRef, useState } from "react";
import { downloadFile } from "../lib/stats";
import { whereOf, sitesApi, type Site } from "../lib/sites";
import { Link, useSearchParams } from "react-router-dom";
import { SeverityBadge, StatusBadge } from "../components/Badges";
import {
  formatDate, incidentsApi, SEVERITY_LABELS, TYPE_LABELS,
  type Incident, type IncidentStatus, type Page,
} from "../lib/incidents";

const LIMIT = 15;

/** Raccourcis de statut affichés en onglets. */
const TABS: { label: string; status: string }[] = [
  { label: "Tous", status: "" },
  { label: "À valider", status: "submitted" },
  { label: "En cours", status: "approved,actions_in_progress" },
  { label: "En vérification", status: "verification" },
  { label: "Renvoyés", status: "returned" },
  { label: "Clôturés", status: "closed" },
];

export function IncidentsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const severity = params.get("severity") ?? "";
  const type = params.get("type") ?? "";
  const q = params.get("q") ?? "";
  const site = params.get("siteId") ?? "";
  // « mine » = tous les sites où je travaille.
  const siteId = site === "mine" ? "" : site;
  const zoneId = siteId ? params.get("zoneId") ?? "" : "";
  const mySites = site === "mine" ? "true" : "";
  const { user } = useAuth();
  const page = Number(params.get("page") ?? 1);

  const [search, setSearch] = useState(q);
  const [sites, setSites] = useState<Site[]>([]);
  const mine = sites.filter((s) => user?.siteIds?.includes(s.id)).length;
  useEffect(() => { sitesApi.list().then(setSites).catch(() => undefined); }, []);
  const [data, setData] = useState<Page<Incident> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  /** Excel de la liste avec les filtres affichés (toutes les pages). */
  const exportExcel = async () => {
    setExporting(true);
    try {
      const p = new URLSearchParams(Object.entries({ status, severity, type, q, siteId, zoneId, mySites }).filter(([, v]) => v));
      await downloadFile(`/incidents/export.xlsx?${p}`, "derricksafe-incidents.xlsx");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: true });
  };

  // Recherche après une courte pause de frappe.
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => update({ q: search }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const filters = { status, severity, type, q, siteId, zoneId, mySites, page, limit: LIMIT };
  const shownFilters = JSON.stringify(filters);
  const wantedFilters = useRef(shownFilters);
  wantedFilters.current = shownFilters;
  /** Relecture discrète : la liste reste à l'écran, et une réponse arrivée après un changement de filtre est ignorée. */
  useLive(["incidents"], () => { incidentsApi.list(filters).then((d) => { if (wantedFilters.current === shownFilters) setData(d); }).catch(() => undefined); });
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    incidentsApi
      .list({ status, severity, type, q, siteId, zoneId, mySites, page, limit: LIMIT })
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [status, severity, type, q, siteId, zoneId, mySites, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;
  const zones = sites.find((x) => x.id === siteId)?.zones ?? [];
  const filtered = Boolean(status || severity || type || q || site);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Incidents</h1>
          <p className="muted">{data ? `${data.total} incident${data.total > 1 ? "s" : ""}` : "\u00a0"}</p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.label} role="tab" aria-selected={status === t.status}
            className={`tab ${status === t.status ? "active" : ""}`} onClick={() => update({ status: t.status })}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="card filters">
        <input type="search" placeholder="Rechercher (référence, titre, description)" value={search}
          onChange={(e) => setSearch(e.target.value)} aria-label="Rechercher" />
        <select value={severity} onChange={(e) => update({ severity: e.target.value })} aria-label="Gravité">
          <option value="">Toutes gravités</option>
          {Object.entries(SEVERITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={type} onChange={(e) => update({ type: e.target.value })} aria-label="Type">
          <option value="">Tous types</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={site} onChange={(e) => update({ siteId: e.target.value, zoneId: "" })} aria-label="Site">
          <option value="">Tous sites</option>
          {mine > 0 && <option value="mine">Mes sites ({mine})</option>}
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {zones.length > 0 && (
          <select value={zoneId} onChange={(e) => update({ zoneId: e.target.value })} aria-label="Zone">
            <option value="">Toutes zones</option>
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
        )}
        <button className="btn outline export-btn" disabled={exporting} onClick={exportExcel}>
          {exporting ? "Export…" : "Exporter Excel"}
        </button>
        {filtered && (
          <button className="btn ghost" onClick={() => { setSearch(""); setParams({}, { replace: true }); }}>
            Effacer les filtres
          </button>
        )}
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className={`card table-wrap ${loading ? "is-loading" : ""}`}>
        <table>
          <thead>
            <tr><th>Référence</th><th>Incident</th><th>Gravité</th><th>Statut</th><th>Déclarant</th><th>Date</th></tr>
          </thead>
          <tbody>
            {data?.items.map((i) => (
              <tr key={i.id} className="row-link">
                <td><Link to={`/incidents/${i.id}`} className="ref">{i.reference}</Link></td>
                <td>
                  <Link to={`/incidents/${i.id}`} className="title-link">{i.title}</Link>
                  <div className="muted small">{TYPE_LABELS[i.type]}{i.siteName ? ` · ${i.siteName}` : ""}{whereOf(i) ? ` · ${whereOf(i)}` : ""}</div>
                </td>
                <td><SeverityBadge severity={i.severity} /></td>
                <td><StatusBadge status={i.status as IncidentStatus} /></td>
                <td className="muted">{i.reporter?.fullName ?? "—"}</td>
                <td className="muted nowrap">{formatDate(i.occurredAt)}</td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr><td colSpan={6} className="empty">
                {filtered ? "Aucun incident ne correspond à ces filtres." : "Aucun incident pour le moment."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {data && pages > 1 && (
        <nav className="pager" aria-label="Pagination">
          <button className="btn ghost" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>← Précédent</button>
          <span className="muted">Page {page} / {pages}</span>
          <button className="btn ghost" disabled={page >= pages} onClick={() => update({ page: String(page + 1) })}>Suivant →</button>
        </nav>
      )}
    </div>
  );
}

