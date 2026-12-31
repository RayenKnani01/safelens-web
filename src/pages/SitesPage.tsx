import { useCallback, useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ScoreBadge, ScoreRulesText, ScoreTrend, reasonsOf } from "../components/SiteScore";
import { SiteFormDialog } from "../components/SiteDialogs";
import { useToast } from "../components/Toast";
import { incidentsApi, type SiteSummary } from "../lib/incidents";
import { SITE_KIND_LABELS, sitesApi, type ScoreRules, type Site, type SiteScore } from "../lib/sites";

const n = (v: number, one: string, many: string) => `${v} ${v > 1 ? many : one}`;

function SiteCard({ s, score, sum, mine }: { s: Site; score?: SiteScore; sum?: SiteSummary; mine: boolean }) {
  const late = score?.current.facts.lateActions ?? 0;
  return (
    <Link to={`/sites/${s.id}`} className="card site-card">
      <div><h3>{s.name}{mine && <span className="tag">votre site</span>}</h3><p className="muted small">{[SITE_KIND_LABELS[s.kind], s.location].filter(Boolean).join(" · ")}</p></div>
      {s.active ? <ScoreBadge score={score?.current ?? { score: null, level: null }} /> : <span className="pill off">Fermé le {new Date(s.closedAt!).toLocaleDateString("fr-FR")}</span>}
      <ul className="plain small">
        <li className={sum?.criticalOpen ? "late" : ""}>{sum?.open ? n(sum.open, "incident ouvert", "incidents ouverts") : "Aucun incident ouvert"}{sum?.criticalOpen ? `, dont ${n(sum.criticalOpen, "critique", "critiques")}` : ""}</li>
        {late > 0 && <li className="late">{n(late, "action en retard", "actions en retard")}</li>}
        <li className="muted">{s.zones.length ? n(s.zones.length, "zone", "zones") : "Pas encore de zone"}{s.hasPlan && " · plan"}{s.approximate && " · position approximative"}</li>
      </ul>
    </Link>
  );
}

function Compare({ scores, rules }: { scores: SiteScore[]; rules: ScoreRules }) {
  const navigate = useNavigate();
  const rows = [...scores].sort((a, b) => (a.current.score ?? 999) - (b.current.score ?? 999) || a.siteName.localeCompare(b.siteName, "fr"));
  const rated = rows.filter((r) => r.trend.some((m) => m.score !== null)), quiet = rows.length - rated.length;
  if (!rated.length) return <div className="card empty">Aucun site n'a encore de note : elle arrive avec le premier signalement, l'inspection ou le permis.</div>;
  return (
    <>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Site</th><th>Note du mois</th><th>Mois dernier</th><th>Depuis 6 mois</th><th>Ce qui enlève des points</th></tr></thead>
          <tbody>
            {rated.map((r) => {
              const last = r.trend[r.trend.length - 2]?.score ?? null, now = r.current.score, diff = now !== null && last !== null ? now - last : null;
              return (
                <tr key={r.siteId} className="clickable" onClick={() => navigate(`/sites/${r.siteId}`)}>
                  <td><Link to={`/sites/${r.siteId}`} className="title-link" onClick={(e) => e.stopPropagation()}>{r.siteName}</Link></td>
                  <td><ScoreBadge score={r.current} /></td>
                  <td className="nowrap">{last ?? "—"}{diff !== null && diff !== 0 && <span className={`small ${diff > 0 ? "up" : "late"}`}> ({diff > 0 ? "+" : "−"}{Math.abs(diff)})</span>}</td>
                  <td><ScoreTrend trend={r.trend} /></td>
                  <td className="small">{reasonsOf(r.current).join(" · ") || <span className="muted">Rien</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {quiet > 0 && <p className="muted small">{n(quiet, "site sans activité ces six derniers mois n'a pas de note.", "sites sans activité ces six derniers mois n'ont pas de note.")}</p>}
      <div className="card"><ScoreRulesText r={rules} /></div>
    </>
  );
}

export function SitesPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[] | null>(null);
  const [scores, setScores] = useState<{ rules: ScoreRules; sites: SiteScore[] } | null>(null);
  const [summary, setSummary] = useState<SiteSummary[]>([]);
  const [tab, setTab] = useState<"open" | "compare" | "closed">("open");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    sitesApi.all().then(setSites).catch((e) => setError(e.message));
    sitesApi.scores().then(setScores).catch((e) => setError(e.message));
    incidentsApi.bySite().then(setSummary).catch(() => undefined);
  }, []);
  useEffect(load, [load]);
  useLive(["sites"], load);

  const mine = new Set(user?.siteIds ?? []), q = query.trim().toLowerCase();
  const scoreOf = new Map(scores?.sites.map((s) => [s.siteId, s])), sumOf = new Map(summary.map((s) => [s.siteId, s]));
  const closed = (sites ?? []).filter((s) => !s.active);
  // Mes sites, puis ceux qui ont le plus d'incidents ouverts.
  const shown = (tab === "closed" ? closed : (sites ?? []).filter((s) => s.active))
    .filter((s) => !q || [s.name, s.code, s.location, s.operator].some((t) => t?.toLowerCase().includes(q)))
    .sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || (sumOf.get(b.id)?.open ?? 0) - (sumOf.get(a.id)?.open ?? 0) || a.name.localeCompare(b.name, "fr"));

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Sites</h1><p className="muted">Chaque site avec ses zones, son plan et sa note de sécurité.</p></div>
        {user?.role === "admin" && <button className="btn primary" onClick={() => setAdding(true)}>Ajouter un site</button>}
      </div>
      <div className="permit-foot">
        <div className="tabs">
          <button className={`tab ${tab === "open" ? "active" : ""}`} onClick={() => setTab("open")}>Sites</button>
          <button className={`tab ${tab === "compare" ? "active" : ""}`} onClick={() => setTab("compare")}>Comparer</button>
          {closed.length > 0 && <button className={`tab ${tab === "closed" ? "active" : ""}`} onClick={() => setTab("closed")}>Fermés ({closed.length})</button>}
        </div>
        {tab !== "compare" && <input type="search" aria-label="Chercher un site" placeholder="Chercher un site" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {tab === "compare" ? (scores ? <Compare scores={scores.sites} rules={scores.rules} /> : !error && <p className="muted">Chargement…</p>)
        : sites === null ? !error && <p className="muted">Chargement…</p> : shown.length === 0 ? <div className="card empty">Aucun site trouvé.</div>
          : <div className="grid-cards">{shown.map((s) => <SiteCard key={s.id} s={s} score={scoreOf.get(s.id)} sum={sumOf.get(s.id)} mine={mine.has(s.id)} />)}</div>}
      {adding && <SiteFormDialog onClose={() => setAdding(false)} onDone={(s) => { toast("Site ajouté", s.name); navigate(`/sites/${s.id}`); }} />}
    </div>
  );
}
