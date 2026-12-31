import { useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { CountUp } from "../components/CountUp";
import { Embers } from "../components/Embers";
import { SitesMap } from "../components/SitesMap";
import { ROLE_LABELS } from "../lib/api";
import { incidentsApi, SEVERITY_LABELS, type SiteSummary } from "../lib/incidents";
import { sitesApi, type Site } from "../lib/sites";
import { LevelPill } from "../components/Weather";
import { weatherApi, type Overview } from "../lib/weather";
import { statsApi, type StatsOverview } from "../lib/stats";
import { ActionsDonut, DetectionsList, TrendChart, TypeChart } from "../components/HseCharts";

export function DashboardPage() {
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [summary, setSummary] = useState<SiteSummary[] | null>(null);
  const [error, setError] = useState("");
  const [months, setMonths] = useState(6);
  const [statsSite, setStatsSite] = useState("");
  const [stats, setStats] = useState<StatsOverview | null>(null);

  useEffect(() => {
    setStats(null);
    statsApi.overview(months, statsSite || undefined).then(setStats).catch((e) => setError(e.message));
  }, [months, statsSite]);

  const loadSites = () => {
    Promise.all([sitesApi.list(), incidentsApi.bySite()])
      .then(([s, sum]) => { setSites(s); setSummary(sum); setError(""); })
      .catch((e) => setError(e.message));
  };
  useEffect(loadSites, []);
  useLive(["incidents", "actions", "sites"], () => {
    loadSites();
    statsApi.overview(months, statsSite || undefined).then(setStats).catch(() => undefined);
  });

  const [weather, setWeather] = useState<Overview | null>(null);
  const loadWeather = () => { weatherApi.overview().then(setWeather).catch(() => undefined); };
  useEffect(loadWeather, []);
  useLive(["weather"], loadWeather);
  const replay = !!weather?.replay;
  const alerts = (weather?.fresh ? weather.sites : []).filter((s) => s.kind !== "office" && (s.days[0]?.level ?? 0) >= 2).sort((a, b) => b.days[0].level - a.days[0].level);

  const total = (k: keyof Pick<SiteSummary, "open" | "toValidate" | "criticalOpen">) =>
    summary ? summary.reduce((n, s) => n + s[k], 0) : null;
  const kpis: { label: string; value: number | null; tone: string; to: string }[] = [
    { label: "Incidents ouverts", value: total("open"), tone: "petrol", to: "/incidents?status=submitted,approved,actions_in_progress,verification,returned" },
    { label: "À valider", value: total("toValidate"), tone: "orange", to: "/incidents?status=submitted" },
    { label: "Critiques ouverts", value: total("criticalOpen"), tone: "red", to: "/incidents?severity=critical" },
    { label: "Sites concernés", value: summary ? summary.filter((s) => s.siteId && s.open > 0).length : null, tone: "teal", to: "/incidents" },
  ];
  const top = (summary ?? []).filter((s) => s.siteId && s.open > 0).slice(0, 6);
  const maxOpen = Math.max(1, ...top.map((s) => s.open));

  return (
    <div className="page">
      <div className="hero">
        <Embers kind="sand" count={14} />
        <div>
          <h1>Bonjour, {user?.fullName.split(" ")[0]}</h1>
          <p>Connecté en tant que {user && ROLE_LABELS[user.role]} · vue d’ensemble des sites ETAP</p>
        </div>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      {alerts.length > 0 && (
        <Link to="/weather" className="card wx-strip">
          <strong>Météo aujourd'hui{replay && " (essai)"}</strong>
          {alerts.slice(0, 4).map((s) => <span key={s.siteId}><LevelPill level={s.days[0].level} /> {s.siteName}</span>)}
          {alerts.length > 4 && <span className="muted">et {alerts.length - 4} autre{alerts.length > 5 && "s"}</span>}
        </Link>
      )}

      <div className="kpis">
        {kpis.map((k) => (
          <Link key={k.label} to={k.to} className={`card kpi tone-${k.tone}`}>
            <span className="muted">{k.label}</span>
            <strong>{k.value === null ? "—" : <CountUp value={k.value} />}</strong>
          </Link>
        ))}
      </div>

      <div className="dash-grid">
        <section className="card map-card">
          <div className="card-head">
            <h2>Carte des sites</h2>
            <div className="legend">
              {(["low", "medium", "high", "critical"] as const).map((s) => (
                <span key={s}><i className={`lg v-${s}`} />{SEVERITY_LABELS[s]}</span>
              ))}
            </div>
          </div>
          <SitesMap sites={sites} summary={summary ?? []} />
          <p className="small muted">Taille du repère : incidents ouverts. Couleur : gravité la plus haute. Cliquez sur un site pour ouvrir sa page.</p>
        </section>

        <section className="card">
          <h2>Sites les plus exposés</h2>
          {summary === null ? <p className="muted">Chargement…</p> : top.length === 0 ? (
            <p className="muted">Aucun incident ouvert rattaché à un site.</p>
          ) : (
            <ul className="rank">
              {top.map((s) => (
                <li key={s.siteId}>
                  <Link to={`/sites/${s.siteId}`}>{s.siteName ?? "Site"}</Link>
                  <div className="bar"><span className={s.maxOpenSeverity ? `v-${s.maxOpenSeverity}` : ""} style={{ width: `${(s.open / maxOpen) * 100}%` }} /></div>
                  <span className="small muted">{s.open} ouvert(s){s.criticalOpen ? ` · ${s.criticalOpen} critique(s)` : ""}</span>
                </li>
              ))}
            </ul>
          )}
          {summary?.some((s) => !s.siteId) && (
            <p className="small muted">{summary.find((s) => !s.siteId)!.total} incident(s) sans site.</p>
          )}
        </section>
      </div>

      <div className="section-head">
        <h2>Indicateurs HSE</h2>
        <div className="row-end">
          <select value={statsSite} onChange={(e) => setStatsSite(e.target.value)} aria-label="Site">
            <option value="">Tous les sites</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <div className="seg" role="group" aria-label="Période">
            {[3, 6, 12].map((m) => (
              <button key={m} className={months === m ? "on" : ""} onClick={() => setMonths(m)}>{m} mois</button>
            ))}
          </div>
        </div>
      </div>

      <div className="kpis kpis-small">
        <Kpi label="Incidents sur la période" value={stats?.kpis.total} sub={stats ? `${stats.kpis.critical} critique(s)` : ""} />
        <Kpi label="Délai moyen de validation" value={stats ? fmt(stats.kpis.avgValidationHours, "h") : undefined} sub="de l’envoi à la validation" />
        <Kpi label="Délai moyen de clôture" value={stats ? fmt(stats.kpis.avgCloseDays, "j") : undefined} sub={stats ? `${stats.kpis.closed} clôturé(s)` : ""} />
        <Kpi label="Actions en retard" value={stats?.kpis.actions.late} sub={stats?.kpis.actions.latePct != null ? `${stats.kpis.actions.latePct} % des actions` : "aucune action"} tone={stats?.kpis.actions.late ? "red" : "teal"} />
        <Kpi label="Rapports aidés par l’IA" value={stats ? fmt(stats.kpis.aiAcceptancePct, "%") : undefined} sub="au moins un champ IA gardé" tone="petrol" />
      </div>

      <div className="charts-grid">
        <section className="card chart-wide">
          <h2>Incidents par mois</h2>
          {stats ? <TrendChart data={stats.trend} /> : <p className="muted">Chargement…</p>}
        </section>
        <section className="card">
          <h2>Par type</h2>
          {stats ? (stats.byType.length ? <TypeChart data={stats.byType} /> : <p className="muted">Aucun incident.</p>) : <p className="muted">Chargement…</p>}
        </section>
        <section className="card">
          <h2>Actions correctives</h2>
          {stats ? <ActionsDonut a={stats.kpis.actions} /> : <p className="muted">Chargement…</p>}
          {stats?.kpis.actions.avgCompleteDays != null && (
            <p className="small muted">Réalisées en {stats.kpis.actions.avgCompleteDays} j en moyenne.</p>
          )}
        </section>
        <section className="card">
          <h2>Dangers vus sur les photos</h2>
          {stats ? <DetectionsList data={stats.topDetections} /> : <p className="muted">Chargement…</p>}
        </section>
      </div>
    </div>
  );
}

const fmt = (v: number | null, unit: string) => (v == null ? "—" : `${v} ${unit}`);

function Kpi({ label, value, sub, tone = "orange" }: { label: string; value?: number | string; sub?: string; tone?: string }) {
  return (
    <div className={`card kpi tone-${tone}`}>
      <span className="muted">{label}</span>
      <strong>{value === undefined ? "…" : <CountUp value={value} />}</strong>
      {sub && <span className="small muted">{sub}</span>}
    </div>
  );
}

export function ComingSoon({ title, sprint }: { title: string; sprint: string }) {
  return (
    <div className="page">
      <h1>{title}</h1>
      <p className="muted">Prévu au {sprint}.</p>
    </div>
  );
}
