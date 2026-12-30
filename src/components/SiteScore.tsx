import { SCORE_LEVELS, type MonthScore, type Score, type ScoreRules, type SiteScore } from "../lib/sites";

const s = (n: number) => (n > 1 ? "s" : "");

/** La note en chiffres et en mots : la couleur seule ne suffit pas. */
export function ScoreBadge({ score, big }: { score: Pick<Score, "score" | "level">; big?: boolean }) {
  if (score.score === null) return <span className="score none">Pas encore de note</span>;
  return <span className={`score ${score.level} ${big ? "big" : ""}`}><strong>{score.score}</strong><span>/100 · {SCORE_LEVELS[score.level!]}</span></span>;
}

/** Six mois d'un coup d'œil ; un mois sans note laisse un trou. */
export function ScoreTrend({ trend, height = 34 }: { trend: MonthScore[]; height?: number }) {
  const W = 120, x = (i: number) => 6 + (i * (W - 12)) / Math.max(1, trend.length - 1), y = (v: number) => 4 + ((100 - v) / 100) * (height - 8);
  const known = trend.map((m, i) => ({ ...m, i })).filter((m) => m.score !== null);
  const text = trend.map((m) => `${m.label} : ${m.score ?? "sans note"}`).join(", ");
  if (!known.length) return <span className="muted small">—</span>;
  const runs = known.reduce<(typeof known)[]>((l, m) => { const last = l[l.length - 1]; if (last && last[last.length - 1].i === m.i - 1) last.push(m); else l.push([m]); return l; }, []);
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${height}`} width={W} height={height} role="img" aria-label={text}><title>{text}</title>
      {runs.map((r) => <polyline key={r[0].i} points={r.map((m) => `${x(m.i)},${y(m.score!)}`).join(" ")} />)}
      {known.map((m) => <circle key={m.i} cx={x(m.i)} cy={y(m.score!)} r={m.i === trend.length - 1 ? 4 : 2.5} className={m.level!} />)}
    </svg>
  );
}

/** Pourquoi cette note : ce qui enlève des points, en clair. */
export function reasonsOf({ facts: f, parts }: Score): string[] {
  const lost = (k: string) => parts.find((p) => p.key === k)?.lost ?? 0;
  const serious = [f.critical && `${f.critical} critique${s(f.critical)}`, f.high && `${f.high} élevé${s(f.high)}`, f.medium && `${f.medium} moyen${s(f.medium)}`].filter(Boolean);
  return [
    lost("incidents") && `Incidents du mois : ${serious.join(", ")} (−${lost("incidents")})`,
    lost("actions") && `${f.lateActions} action${s(f.lateActions)} corrective${s(f.lateActions)} en retard (−${lost("actions")})`,
    lost("inspections") && (f.inspectionsDue ? `${f.inspectionsDue - f.inspectionsOnTime} inspection${s(f.inspectionsDue - f.inspectionsOnTime)} sur ${f.inspectionsDue} en retard ou pas faite${s(f.inspectionsDue - f.inspectionsOnTime)} (−${lost("inspections")})` : `Aucune inspection ce mois-là (−${lost("inspections")})`),
  ].filter(Boolean) as string[];
}

export function ScoreRulesText({ r }: { r: ScoreRules }) {
  return (
    <details className="rules">
      <summary>Comment la note est calculée</summary>
      <ul>
        <li>Chaque mois part de 100.</li>
        <li>Incidents : −{r.critical} s'il est critique, −{r.high} élevé, −{r.medium} moyen ({r.incidentsMax} points au plus).</li>
        <li>Un petit problème ou un presque-accident n'enlève rien : signaler ne doit jamais coûter.</li>
        <li>Action corrective en retard : −{r.lateAction} chacune ({r.actionsMax} au plus).</li>
        <li>Inspections pas faites à temps : jusqu'à −{r.inspectionsMax}. Aucune inspection dans le mois : −{r.noInspection}.</li>
        <li>{r.good} et plus : bon. De {r.watch} à {r.good - 1} : à surveiller. En dessous : à améliorer.</li>
      </ul>
      <p className="muted small">Ces points sont une proposition de DerrickSafe, à confirmer par ETAP. Un grand site signale plus qu'un petit : comparez surtout un site à lui-même, d'un mois à l'autre.</p>
    </details>
  );
}

export function ScoreCard({ s: site }: { s: SiteScore }) {
  const c = site.current, why = reasonsOf(c);
  return (
    <section className="card stack">
      <div className="card-head"><h2>Note de sécurité</h2><ScoreTrend trend={site.trend} /></div>
      <ScoreBadge score={c} big />
      {c.score === null ? <p className="muted small">Rien ne s'est passé ce mois-ci : ni signalement, ni action, ni inspection, ni permis.</p>
        : why.length ? <ul className="plain">{why.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="muted small">Rien n'enlève de points ce mois-ci.</p>}
      <p className="muted small">{c.facts.minor > 0 && `${c.facts.minor} petit${s(c.facts.minor)} problème${s(c.facts.minor)} ou presque-accident${s(c.facts.minor)} signalé${s(c.facts.minor)}, sans effet sur la note. `}Mois en cours, note provisoire.</p>
    </section>
  );
}
