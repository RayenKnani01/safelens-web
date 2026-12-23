import { api, ApiError, tokenStore } from "./api";

type Ref = { id: string; fullName: string } | null;
export type Severity = "low" | "medium" | "high" | "critical";
export interface ChecklistItem { key: string; text: string; severity: Severity }
export interface Checklist { id: string; name: string; description: string; active: boolean; items: ChecklistItem[] }
export interface Inspection {
  id: string; title: string; templateId: string; items: ChecklistItem[]; siteId: string | null; siteName: string | null;
  assignee: Ref; createdBy: Ref; dueDate: string; status: "planned" | "done"; overdue: boolean;
  answers: { key: string; value: "ok" | "nok" | "na"; comment: string }[]; note: string; completedAt: string | null;
  score: number | null; nonConformities: number; incidentIds: string[]; canComplete: boolean;
  spontaneous: boolean; scheduleId: string | null; photos: { id: string; itemKey: string; url: string }[];
}
export interface Schedule {
  id: string; title: string; templateId: string; siteId: string | null; siteName: string | null; assignee: Ref;
  frequency: "weekly" | "monthly"; weekday: number; dayOfMonth: number; startDate: string; active: boolean;
  lastDueDate: string | null; nextDueDate: string | null;
}
export const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
export interface Handover {
  id: string; siteName: string | null; author: Ref; createdAt: string; status: "processing" | "ready" | "failed";
  language: string; transcript: string; summary: string; inProgress: string[]; risks: string[]; toDo: string[];
  error: string; audioUrl: string; acknowledgedBy: { user: Ref; at: string }[]; acknowledged: boolean;
}
export interface AskResult { answer: string; sources: { id: string; reference: string; title: string; status: string }[]; searched: number }
export interface MonthlyReport {
  month: string; label: string; title: string; overview: string; highlights: string[]; recommendations: string[];
  kpis: Record<string, number | null>; generatedAt: string;
}
export interface AuditEntry {
  id: string; at: string; user: Ref; role: string | null; action: string; method: string; path: string;
  entity: string; entityId: string | null; details: Record<string, unknown>; status: number;
}

export const SEVERITY_LABELS: Record<Severity, string> = { low: "Faible", medium: "Moyenne", high: "Élevée", critical: "Critique" };

const qs = (q: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));

export const inspectionsApi = {
  checklists: (all = false) => api<Checklist[]>(`/checklists${all ? "?all=1" : ""}`),
  createChecklist: (b: { name: string; description?: string; items: { text: string; severity: Severity }[] }) =>
    api<Checklist>("/checklists", { method: "POST", body: JSON.stringify(b) }),
  updateChecklist: (id: string, b: { name: string; description?: string; items: { key?: string; text: string; severity: Severity }[]; active: boolean }) =>
    api<Checklist>(`/checklists/${id}`, { method: "PATCH", body: JSON.stringify(b) }),
  plan: (b: { templateId: string; assigneeId: string; dueDate: string; siteId?: string }) =>
    api<Inspection>("/inspections", { method: "POST", body: JSON.stringify(b) }),
  list: (q: { scope?: string; status?: string } = {}) => api<Inspection[]>(`/inspections?${qs(q)}`),
  schedules: () => api<Schedule[]>("/inspection-schedules"),
  createSchedule: (b: { templateId: string; assigneeId: string; siteId?: string; frequency: "weekly" | "monthly"; weekday?: number; dayOfMonth?: number }) =>
    api<Schedule>("/inspection-schedules", { method: "POST", body: JSON.stringify(b) }),
  setScheduleActive: (id: string, active: boolean) =>
    api<Schedule>(`/inspection-schedules/${id}`, { method: "PATCH", body: JSON.stringify({ active }) }),
};

export const handoversApi = {
  list: () => api<Handover[]>("/handovers"),
  ack: (id: string) => api<Handover>(`/handovers/${id}/ack`, { method: "POST" }),
};

export const assistantApi = {
  ask: (question: string) => api<AskResult>("/assistant/ask", { method: "POST", body: JSON.stringify({ question }) }),
  monthly: () => api<MonthlyReport[]>("/assistant/monthly"),
  generate: (month: string) => api<MonthlyReport>("/assistant/monthly", { method: "POST", body: JSON.stringify({ month }) }),
};

export const auditApi = {
  list: (q: { entity?: string; action?: string; page?: number }) =>
    api<{ items: AuditEntry[]; total: number; page: number; limit: number }>(`/audit?${qs({ ...q, limit: 50 })}`),
};

export { ApiError, tokenStore };
