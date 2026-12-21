import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { assistantApi, type MonthlyReport } from "../lib/extensions";

const KPI_LABELS: Record<string, string> = {
  total: "Incidents", critical: "Critiques", closed: "Clôturés", avgValidationHours: "Validation (h)", avgCloseDays: "Clôture (j)",
};

export function MonthlyPage() {
  const { user } = useAuth();
  const canGenerate = user?.role !== "viewer";
  const [items, setItems] = useState<MonthlyReport[] | null>(null);
  const [current, setCurrent] = useState<MonthlyReport | null>(null);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => assistantApi.monthly().then((r) => { setItems(r); setCurrent((c) => c ?? r[0] ?? null); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const generate = async () => {
    setBusy(true); setError("");
    try {
      const r = await assistantApi.generate(month);
      setCurrent(r);
      await load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Synthèse HSE mensuelle</h1>
          <p className="muted">Rédigée par l'IA à partir des indicateurs du mois. Générée automatiquement le 1er de chaque mois.</p>
        </div>
        {canGenerate && (
          <div className="row-inline">
            <input type="month" value={month} max={new Date().toISOString().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} />
            <button className="btn primary" disabled={busy} onClick={generate}>{busy ? "Rédaction…" : "Générer"}</button>
          </div>
        )}
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="two-cols">
        <div className="card months">
          {items === null ? <p className="muted">Chargement…</p> : items.length === 0 ? <p className="muted">Aucune synthèse.</p>
            : items.map((r) => <button key={r.month} className={`tab ${current?.month === r.month ? "active" : ""}`} onClick={() => setCurrent(r)}>{r.label}</button>)}
        </div>
        {current && (
          <article className="card report">
            <p className="muted small">{current.label} · rédigée le {new Date(current.generatedAt).toLocaleDateString("fr-FR")}</p>
            <h2>{current.title}</h2>
            <div className="kpi-row">
              {Object.entries(current.kpis).filter(([k]) => KPI_LABELS[k]).map(([k, v]) => (
                <div key={k} className="kpi"><strong>{v ?? "—"}</strong><span>{KPI_LABELS[k]}</span></div>
              ))}
            </div>
            <p>{current.overview}</p>
            {current.highlights.length > 0 && <><h3>Faits marquants</h3><ul>{current.highlights.map((h, i) => <li key={i}>{h}</li>)}</ul></>}
            {current.recommendations.length > 0 && <><h3>Recommandations</h3><ul>{current.recommendations.map((h, i) => <li key={i}>{h}</li>)}</ul></>}
            <button className="btn ghost" onClick={() => window.print()}>Imprimer</button>
          </article>
        )}
      </div>
    </div>
  );
}
