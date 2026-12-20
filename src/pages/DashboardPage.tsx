import { useAuth } from "../auth/AuthContext";
import { ROLE_LABELS } from "../lib/api";

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <div className="page">
      <h1>Bonjour, {user?.full_name.split(" ")[0]}</h1>
      <p className="muted">Connecté en tant que {user && ROLE_LABELS[user.role]}. Les indicateurs arrivent au Sprint 7.</p>
      <div className="kpis">
        {["Incidents ouverts", "En attente de validation", "Actions en retard", "Jours sans accident"].map((k) => (
          <div className="card kpi" key={k}><span className="muted">{k}</span><strong>—</strong></div>
        ))}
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
