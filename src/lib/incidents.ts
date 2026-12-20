import { api } from "./api";

export type IncidentStatus =
  | "draft" | "submitted" | "returned" | "approved" | "actions_in_progress" | "verification" | "closed";
export type Severity = "low" | "medium" | "high" | "critical";
export type IncidentType =
  | "ppe" | "fire" | "smoke" | "leak" | "spill" | "fall" | "electrical" | "near_miss" | "other";

export interface UserRef { id: string; fullName: string }

export type TranscriptStatus = "none" | "pending" | "done" | "failed" | "unavailable";

export interface MediaItem {
  id: string;
  kind: "photo" | "audio";
  mimeType: string;
  size: number;
  createdAt: string;
  url: string;
  transcript: { status: TranscriptStatus; text: string; language: string | null; error: string | null };
}

export interface Incident {
  id: string;
  reference: string;
  title: string;
  description: string;
  type: IncidentType;
  severity: Severity;
  status: IncidentStatus;
  location: { lat: number; lng: number } | null;
  place: string;
  siteId: string | null;
  reporter: UserRef | null;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
  history: { at: string; by: UserRef | null; from: IncidentStatus | null; to: IncidentStatus; comment?: string }[];
  media: MediaItem[];
  allowedTransitions: { to: IncidentStatus; commentRequired: boolean }[];
  canEdit: boolean;
}

export interface Page<T> { items: T[]; total: number; page: number; limit: number }

export const STATUS_LABELS: Record<IncidentStatus, string> = {
  draft: "Brouillon",
  submitted: "À valider",
  returned: "Renvoyé",
  approved: "Validé",
  actions_in_progress: "Actions en cours",
  verification: "En vérification",
  closed: "Clôturé",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  low: "Faible", medium: "Moyenne", high: "Élevée", critical: "Critique",
};

export const TYPE_LABELS: Record<IncidentType, string> = {
  ppe: "EPI manquant", fire: "Feu", smoke: "Fumée", leak: "Fuite", spill: "Déversement",
  fall: "Chute / hauteur", electrical: "Électrique", near_miss: "Presque-accident", other: "Autre",
};

/** Libellé du bouton qui mène à ce statut. */
export const ACTION_LABELS: Partial<Record<IncidentStatus, string>> = {
  submitted: "Envoyer",
  approved: "Valider",
  returned: "Renvoyer au déclarant",
  actions_in_progress: "Lancer les actions",
  verification: "Passer en vérification",
  closed: "Clôturer",
};

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export interface IncidentFilters {
  status?: string; severity?: string; type?: string; q?: string; page?: number; limit?: number;
}

export const incidentsApi = {
  list: (f: IncidentFilters) => {
    const params = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== "") params.set(k, String(v)); });
    return api<Page<Incident>>(`/incidents?${params}`);
  },
  get: (id: string) => api<Incident>(`/incidents/${id}`),
  retranscribe: (id: string, mediaId: string) =>
    api<MediaItem>(`/incidents/${id}/media/${mediaId}/transcribe`, { method: "POST" }),
  transition: (id: string, to: IncidentStatus, comment?: string) =>
    api<Incident>(`/incidents/${id}/transitions`, { method: "POST", body: JSON.stringify({ to, comment }) }),
};
