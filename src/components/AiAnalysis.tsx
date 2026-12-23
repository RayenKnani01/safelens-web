import { CountUp } from "./CountUp";
import { DETECTION_LABELS, SEVERITY_LABELS, TYPE_LABELS, type Incident } from "../lib/incidents";

const FIELD_LABELS: Record<string, string> = { title: "Titre", description: "Description", type: "Type", severity: "Gravité", place: "Lieu", site: "Site" };

/** Ce que l'IA a proposé pour cet incident, et ce que l'inspecteur en a gardé. */
export function AiAnalysis({ incident }: { incident: Incident }) {
  const ai = incident.aiDraft;
  if (!ai || ai.status === "none") return null;

  if (ai.status !== "done" || !ai.proposal) {
    const msg = ai.status === "pending" ? "Analyse en cours…" : ai.error ?? "L’IA n’a pas pu analyser ce signalement.";
    return (
      <section className="card ai-card">
        <AiHeader />
        {ai.status === "pending" && <div className="ai-scan" aria-hidden="true" />}
        <p className="muted">{msg}</p>
      </section>
    );
  }

  const p = ai.proposal;
  const counts = ai.detections.reduce<Record<string, number>>((m, d) => ({ ...m, [d.label]: (m[d.label] ?? 0) + 1 }), {});
  const score = ai.riskScore ?? p.probability * p.consequence;
  const kept = ai.acceptedFields ?? [];
  const changed: string[] = [];
  if (p.title && incident.title !== p.title) changed.push("title");
  if (p.type && incident.type !== p.type) changed.push("type");
  if (ai.suggestedSeverity && incident.severity !== ai.suggestedSeverity) changed.push("severity");

  return (
    <section className="card ai-card">
      <AiHeader model={ai.model} at={ai.generatedAt} />

      <div className="ai-risk">
        <div className="ai-matrix" aria-label={`Probabilité ${p.probability} sur 5, conséquence ${p.consequence} sur 5`}>
          {[5, 4, 3, 2, 1].map((c) =>
            [1, 2, 3, 4, 5].map((pr) => {
              const v = pr * c;
              const band = v >= 15 ? "critical" : v >= 10 ? "high" : v >= 5 ? "medium" : "low";
              return <span key={`${pr}-${c}`} className={`cell b-${band} ${pr === p.probability && c === p.consequence ? "on" : ""}`} />;
            }),
          )}
        </div>
        <div>
          <div className="ai-score">
            <strong><CountUp value={score} /></strong><span>/25</span>
            {ai.suggestedSeverity && <span className={`sev-pill v-${ai.suggestedSeverity}`}>{SEVERITY_LABELS[ai.suggestedSeverity]}</span>}
          </div>
          <div className="small muted">Probabilité {p.probability} × conséquence {p.consequence}</div>
          {p.risk_justification && !/^probabilit/i.test(p.risk_justification) && <p className="small">{p.risk_justification}</p>}
          {ai.riskReason && <p className="small muted">{ai.riskReason}</p>}
        </div>
      </div>

      {(Object.keys(counts).length > 0 || p.hazards.length > 0) && (
        <>
          <h3>Dangers repérés</h3>
          <div className="chips">
            {Object.entries(counts).map(([l, n]) => (
              <span key={l} className="chip det">📷 {DETECTION_LABELS[l] ?? l}{n > 1 ? ` ×${n}` : ""}</span>
            ))}
            {p.hazards.map((h) => <span key={h} className="chip haz">⚠ {h}</span>)}
          </div>
        </>
      )}
      {!ai.detectionRan && <p className="small muted">Pas d’analyse photo : proposition basée sur la note vocale.</p>}

      {p.actions.length > 0 && (
        <>
          <h3>Actions immédiates suggérées</h3>
          <ul className="ai-list">{p.actions.map((a) => <li key={a}>{a}</li>)}</ul>
        </>
      )}

      <h3>Proposition et décision de l’inspecteur</h3>
      <dl className="facts">
        <dt>Titre proposé</dt><dd>{p.title}</dd>
        <dt>Type proposé</dt><dd>{TYPE_LABELS[p.type] ?? p.type}</dd>
        <dt>Champs gardés</dt>
        <dd>{kept.length ? kept.map((f) => FIELD_LABELS[f] ?? f).join(", ") : <span className="muted">aucun</span>}</dd>
        {changed.length > 0 && (<><dt>Modifiés par l’inspecteur</dt><dd>{changed.map((f) => FIELD_LABELS[f]).join(", ")}</dd></>)}
      </dl>
    </section>
  );
}

function AiHeader({ model, at }: { model?: string | null; at?: string | null }) {
  return (
    <div className="ai-head">
      <span className="ai-icon" aria-hidden>✦</span>
      <h2>Analyse IA</h2>
      {model && (
        <span className="muted small">
          {model}{at ? ` · ${new Date(at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : ""}
        </span>
      )}
    </div>
  );
}
