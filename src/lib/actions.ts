import { api, ApiError, tokenStore } from "./api";

export type ActionStatus = "open" | "done" | "verified";

export interface CorrectiveAction {
  id: string;
  incident: { id: string; reference: string; title: string; place: string; siteName: string | null; severity: string };
  title: string;
  description: string;
  assignee: { id: string; fullName: string } | null;
  createdBy: { id: string; fullName: string } | null;
  dueDate: string;
  status: ActionStatus;
  overdue: boolean;
  fromAi: boolean;
  completionNote: string;
  proofUrl: string | null;
  completedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  history: { at: string; by: { fullName: string } | null; event: string; comment?: string }[];
  canComplete: boolean;
  canVerify: boolean;
}

export interface Assignee { id: string; fullName: string; role: string; siteIds?: string[] }

export const ACTION_STATUS_LABELS: Record<ActionStatus, string> = { open: "À faire", done: "À vérifier", verified: "Vérifiée" };
export const ACTION_EVENT_LABELS: Record<string, string> = {
  created: "assignée", reassigned: "réaffectée", done: "réalisée", verified: "validée", rejected: "à reprendre",
};

export const actionsApi = {
  forIncident: (incidentId: string) => api<CorrectiveAction[]>(`/incidents/${incidentId}/actions`),
  create: (incidentId: string, body: { title: string; assigneeId: string; dueDate: string; description?: string; fromAi?: boolean }) =>
    api<CorrectiveAction>(`/incidents/${incidentId}/actions`, { method: "POST", body: JSON.stringify(body) }),
  list: (q: { scope?: "mine" | "all"; status?: string } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return api<CorrectiveAction[]>(`/actions?${p}`);
  },
  verify: (id: string, accepted: boolean, comment?: string) =>
    api<CorrectiveAction>(`/actions/${id}/verify`, { method: "POST", body: JSON.stringify({ accepted, comment }) }),
  assignees: () => api<Assignee[]>("/users/assignees"),
};

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  incidentId: string | null;
  actionId: string | null;
  /** Autre objet concerné (inspection, permis…). */
  targetId: string | null;
  read: boolean;
  createdAt: string;
}

export const notificationsApi = {
  list: () => api<{ items: AppNotification[]; unread: number }>("/notifications"),
  read: (id: string) => api<void>(`/notifications/${id}/read`, { method: "POST" }),
  readAll: () => api<{ updated: number }>("/notifications/read-all", { method: "POST" }),
};

/** Télécharge la fiche PDF d'un incident. */
export const downloadIncidentPdf = (id: string, reference: string) => downloadPdf(`/incidents/${id}/pdf`, reference);

export async function downloadPdf(path: string, reference: string) {
  const token = tokenStore.get();
  const res = await fetch(`/api${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, `PDF indisponible (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `${reference}.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const formatDay = (s: string) => new Date(s).toLocaleDateString("fr-FR");
