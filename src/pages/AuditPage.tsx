import { useEffect, useState } from "react";
import { ROLE_LABELS, type Role } from "../lib/api";
import { type AuditEntry, auditApi } from "../lib/extensions";

const ENTITIES: [string, string][] = [
  ["", "Tout"], ["auth", "Connexions et comptes"], ["incident", "Incidents"], ["action", "Actions"], ["inspection", "Inspections"],
  ["permit", "Permis de travail"], ["ppe", "EPI"], ["checklist", "Check-lists"], ["handover", "Passations"], ["user", "Utilisateurs"], ["assistant", "Assistant"],
];

/** Actions de compte en clair ; les autres gardent leur nom technique. */
const LABELS: Record<string, string> = {
  "auth.login": "Connexion", "auth.code_sent": "Mot de passe correct, code demandé", "auth.logout": "Déconnexion",
  "auth.register": "Demande de compte", "auth.register_verified": "Demande confirmée", "auth.password_forgot": "Mot de passe oublié",
  "auth.password_reset": "Nouveau mot de passe", "auth.invitation_accepted": "Invitation acceptée", "auth.profile": "Profil modifié",
  "auth.photo": "Photo de profil modifiée", "auth.password": "Mot de passe changé", "auth.email": "Adresse changée", "auth.totp_enabled": "Application d'authentification activée",
  "auth.totp_disabled": "Application d'authentification retirée", "auth.logout_others": "Autres appareils déconnectés", "auth.logout_device": "Appareil déconnecté",
  "user.invite": "Invitation envoyée", "user.approve": "Compte validé", "user.reject": "Demande refusée", "user.unlock": "Compte débloqué",
  "user.logout": "Personne déconnectée", "user.reset_totp": "Application d'authentification retirée", "user.update": "Compte modifié", "user.delete": "Compte supprimé", "user.photo": "Photo de profil retirée",
  "permit.create": "Permis demandé", "permit.approve": "Permis signé", "permit.reject": "Permis refusé", "permit.cancel": "Permis annulé",
  "permit.gas_test": "Mesure de gaz", "permit.start": "Travail commencé", "permit.suspend": "Travail arrêté", "permit.resume": "Reprise autorisée",
  "permit.hand_back": "Zone rendue", "permit.close": "Zone vérifiée", "permit.photo": "Photo du chantier",
  "ppe.receive": "Livraison d'EPI", "ppe.count": "Inventaire d'EPI", "ppe.stock": "Seuil d'alerte modifié", "ppe.request": "EPI demandé", "ppe.refuse": "Demande d'EPI refusée",
  "ppe.cancel": "Demande d'EPI annulée", "ppe.issue": "EPI remis", "ppe.confirm": "Réception confirmée", "ppe.return": "Retour d'EPI", "ppe.unit": "Équipement ajouté", "ppe.check": "Équipement contrôlé",
  "incident.zone": "Zone d'un incident précisée", "incident.evacuation": "Réponse à l'évacuation automatique", "site.create": "Site ajouté", "site.update": "Site modifié", "site.close": "Site fermé", "site.reopen": "Site rouvert", "site.zone": "Zones du site modifiées", "site.plan": "Plan du site modifié", "site.layout": "Repères du plan modifiés",
  "setting.update": "Réglages modifiés", "setting.test_mail": "E-mail d'essai",
};
const label = (action: string) => {
  const failed = action.endsWith("_failed");
  const text = LABELS[failed ? action.slice(0, -7) : action];
  return text ? <span title={action}>{text}{failed && <span className="late"> : échec</span>}</span> : <code>{action}</code>;
};

export function AuditPage() {
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AuditEntry[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    auditApi.list({ entity, page }).then(setData).catch((e) => setError(e.message));
  }, [entity, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Journal d'audit</h1>
          <p className="muted">Toutes les modifications et connexions, horodatées. Les mots de passe ne sont jamais enregistrés.</p>
        </div>
      </div>
      <div className="tabs">
        {ENTITIES.map(([k, l]) => <button key={k} className={`tab ${entity === k ? "active" : ""}`} onClick={() => { setEntity(k); setPage(1); }}>{l}</button>)}
      </div>
      {error && <div className="alert">{error}</div>}
      <div className="card table-wrap">
        {data === null ? <p className="muted">Chargement…</p> : data.items.length === 0 ? <p className="muted empty">Aucune entrée.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Utilisateur</th><th>Action</th><th>Détails</th><th>Résultat</th></tr></thead>
            <tbody>{data.items.map((e) => (
              <tr key={e.id}>
                <td className="nowrap">{new Date(e.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" })}</td>
                <td>{e.user?.fullName ?? "—"}{e.role && <div className="muted small">{ROLE_LABELS[e.role as Role] ?? e.role}</div>}</td>
                <td>{label(e.action)}</td>
                <td className="small">{Object.entries(e.details).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ") || <span className="muted">{e.path}</span>}</td>
                <td><span className={`pill ${e.status < 400 ? "p-verified" : "p-late"}`}>{e.status}</span></td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="row-inline">
          <button className="btn ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Précédent</button>
          <span className="muted">Page {page} / {pages}</span>
          <button className="btn ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant →</button>
        </div>
      )}
    </div>
  );
}
