import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { SitesMap } from "../components/SitesMap";
import { ROLE_LABELS } from "../lib/api";
import { incidentsApi, SEVERITY_LABELS, type SiteSummary } from "../lib/incidents";
import { sitesApi, type Site } from "../lib/sites";

export function DashboardPage() {
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [summary, setSummary] = useState<SiteSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([sitesApi.list(), incidentsApi.bySite()])
      .then(([s, sum]) => { setSites(s); setSummary(sum); })
      .catch((e) => setError(e.message));
  }, []);

  const total = (k: keyof Pick<SiteSummary, "open" | "toValidate" | "criticalOpen">) =>
    summary ? summary.reduce((n, s) => n + s[k], 0) : null;
  const kpis: { label: string; value: number | null; tone: string; to: string }[] = [
    { label: "Incidents ouverts", value: total("open"), tone: "violet", to: "/incidents?status=submitted,approved,actions_in_progress,verification,returned" },
    { label: "À valider", value: total("toValidate"), tone: "orange", to: "/incidents?status=submitted" },
    { label: "Critiques ouverts", value: total("criticalOpen"), tone: "red", to: "/incidents?severity=critical" },
    { label: "Sites concernés", value: summary ? summary.filter((s) => s.siteId && s.open > 0).length : null, tone: "teal", to: "/incidents" },
  ];
  const top = (summary ?? []).filter((s) => s.siteId && s.open > 0).slice(0, 6);
  const maxOpen = Math.max(1, ...top.map((s) => s.open));

  return (
    <div className="page">
      <div className="hero">
        <div>
          <h1>Bonjour, {user?.fullName.split(" ")[0]}</h1>
          <p>Connecté en tant que {user && ROLE_LABELS[user.role]} · vue d’ensemble des sites ETAP</p>
        </div>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="kpis">
        {kpis.map((k) => (
          <Link key={k.label} to={k.to} className={`card kpi tone-${k.tone}`}>
            <span className="muted">{k.label}</span>
            <strong>{k.value ?? "—"}</strong>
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
          <p className="small muted">Taille du repère : incidents ouverts. Couleur : gravité la plus haute. Cliquez sur un site pour voir ses incidents.</p>
        </section>

        <section className="card">
          <h2>Sites les plus exposés</h2>
          {summary === null ? <p className="muted">Chargement…</p> : top.length === 0 ? (
            <p className="muted">Aucun incident ouvert rattaché à un site.</p>
          ) : (
            <ul className="rank">
              {top.map((s) => (
                <li key={s.siteId}>
                  <Link to={`/incidents?siteId=${s.siteId}`}>{s.siteName ?? "Site"}</Link>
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
