import { SEVERITY_LABELS, STATUS_LABELS, type IncidentStatus, type Severity } from "../lib/incidents";

export function StatusBadge({ status }: { status: IncidentStatus }) {
  return <span className={`badge-status s-${status}`}>{STATUS_LABELS[status]}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`badge-sev v-${severity}`}>
      <span className="dot" aria-hidden />
      {SEVERITY_LABELS[severity]}
    </span>
  );
}
