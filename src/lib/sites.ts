import { api, type Role, type User } from "./api";
import type { IncidentStatus, Severity } from "./incidents";
import type { PermitStatus, PermitType } from "./permits";
import type { DaySummary, HourRisk } from "./weather";

export type SiteKind = "field" | "offshore" | "terminal" | "plant" | "refinery" | "office";
export type ZoneKind = "well" | "process" | "tank" | "loading" | "pipeline" | "power" | "workshop" | "living" | "other";
export type MarkerKind = "assembly" | "exit" | "extinguisher" | "first_aid" | "shower" | "stop";

export interface ZoneRef { id: string; name: string; kind: ZoneKind }
export interface Site {
  id: string;
  name: string;
  code: string | null;
  kind: SiteKind;
  location: string | null;
  operator: string | null;
  lat: number | null;
  lng: number | null;
  approximate: boolean;
  assemblyPoint: string;
  emergencyPhone: string;
  active: boolean;
  closedAt: string | null;
  zones: ZoneRef[];
  hasPlan: boolean;
}
/** Place sur le plan, de 0 à 1 ; null si la zone n'y est pas. */
export interface Zone extends ZoneRef { x: number | null; y: number | null }
export interface PlanMarker { kind: MarkerKind; label: string; x: number; y: number }
export interface SiteDetail extends Omit<Site, "zones"> {
  zones: Zone[];
  plan: { url: string; width: number; height: number; at: string } | null;
  markers: PlanMarker[];
  closedReason: string;
  can: { manage: boolean; edit: boolean };
}

export type ScoreLevel = "good" | "watch" | "poor";
export interface ScoreFacts {
  critical: number; high: number; medium: number; minor: number; lateActions: number;
  inspectionsDue: number; inspectionsOnTime: number; inspectionsDone: number; permits: number; ended: boolean;
}
export interface Score { score: number | null; level: ScoreLevel | null; parts: { key: "incidents" | "actions" | "inspections"; lost: number; max: number }[]; facts: ScoreFacts }
export interface MonthScore { month: string; label: string; score: number | null; level: ScoreLevel | null }
export interface SiteScore { siteId: string; siteName: string; current: Score; trend: MonthScore[] }
export interface ScoreRules {
  critical: number; high: number; medium: number; incidentsMax: number; lateAction: number; actionsMax: number; inspectionsMax: number; noInspection: number; good: number; watch: number;
}

export interface Person { id: string; fullName: string; role: Role; photo: string | null }
export interface SiteOverview {
  site: SiteDetail;
  emergencyId: string | null;
  weather: { now: HourRisk | null; today: DaySummary | null } | null;
  incidents: {
    open: number; critical: number; toValidate: number; month: number;
    items: { id: string; reference: string; title: string; severity: Severity; status: IncidentStatus; occurredAt: string; zoneName: string | null; place: string }[];
  };
  actions: { open: number; late: number; items: { id: string; title: string; dueDate: string; late: boolean; assignee: string | null; incidentId: string; reference: string }[] } | null;
  permits: {
    active: number; waiting: number; overdue: number;
    items: { id: string; reference: string; title: string; type: PermitType; status: PermitStatus; overdue: boolean; place: string; zoneName: string | null; startAt: string; endAt: string }[];
  };
  inspections: { planned: number; late: number; items: { id: string; title: string; dueDate: string; late: boolean; assignee: string | null }[] };
  ppe: { low: { id: string; item: string; size: string; quantity: number; min: number }[]; checksDue: number; lines: number } | null;
  people: { inCharge: Person[]; team: Person[] };
  score: SiteScore | null;
  byZone: { zoneId: string | null; name: string | null; kind: ZoneKind | null; total: number; open: number; serious: number }[];
}
export interface ClosingCheck {
  emergency: boolean; permits: number; openIncidents: number; openActions: number; inspections: number; schedules: number; people: number;
}
export interface SiteForm { name: string; code?: string; kind: SiteKind; location?: string; operator?: string; lat?: number; lng?: number }

export const SITE_KIND_LABELS: Record<SiteKind, string> = {
  field: "Champ", offshore: "Offshore", terminal: "Terminal", plant: "Usine gaz", refinery: "Raffinerie", office: "Bureau",
};
export const ZONE_KINDS: Record<ZoneKind, string> = {
  well: "Puits", process: "Traitement", tank: "Stockage", loading: "Chargement", pipeline: "Pipeline", power: "Électricité", workshop: "Atelier", living: "Base vie", other: "Autre",
};
/** Repères du plan ; vert : secours, rouge : incendie et arrêt, comme les panneaux de sécurité. */
export const MARKER_KINDS: Record<MarkerKind, { label: string; tone: "green" | "red" }> = {
  assembly: { label: "Point de rassemblement", tone: "green" }, exit: { label: "Issue de secours", tone: "green" }, first_aid: { label: "Premiers secours", tone: "green" },
  shower: { label: "Douche de sécurité", tone: "green" }, extinguisher: { label: "Extincteur", tone: "red" }, stop: { label: "Arrêt d'urgence", tone: "red" },
};
/** Zones qu'on trouve presque partout, pour ne pas partir d'une liste vide. */
export const USUAL_ZONES: Record<SiteKind, [string, ZoneKind][]> = {
  field: [["Puits", "well"], ["Séparation", "process"], ["Bacs de stockage", "tank"], ["Torche", "process"], ["Atelier", "workshop"], ["Groupe électrogène", "power"], ["Base vie", "living"]],
  offshore: [["Tête de puits", "well"], ["Pont principal", "process"], ["Séparation", "process"], ["Hélipont", "loading"], ["Torche", "process"], ["Quartiers", "living"]],
  terminal: [["Bacs de stockage", "tank"], ["Jetée", "loading"], ["Salle des pompes", "process"], ["Poste électrique", "power"], ["Atelier", "workshop"], ["Bureaux", "living"]],
  plant: [["Unité de traitement", "process"], ["Compresseurs", "process"], ["Bacs de stockage", "tank"], ["Torche", "process"], ["Poste électrique", "power"], ["Atelier", "workshop"], ["Bureaux", "living"]],
  refinery: [["Distillation", "process"], ["Bacs de stockage", "tank"], ["Chargement camions", "loading"], ["Torche", "process"], ["Poste électrique", "power"], ["Atelier", "workshop"], ["Laboratoire", "workshop"]],
  office: [["Bureaux", "living"], ["Archives", "other"], ["Parking", "other"], ["Local technique", "power"]],
};
export const SCORE_LEVELS: Record<ScoreLevel, string> = { good: "Bon", watch: "À surveiller", poor: "À améliorer" };

/** Où exactement : la zone, puis l'équipement. */
export const whereOf = (x: { zoneName?: string | null; place?: string }) => [x.zoneName, x.place].filter(Boolean).join(" · ");
export const canEditSite = (user: User | null, siteId: string) =>
  user?.role === "admin" || user?.role === "hse_manager" || (user?.role === "supervisor" && (!user.siteIds?.length || user.siteIds.includes(siteId)));

const send = <T>(path: string, method: string, body?: unknown) => api<T>(`/sites${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const sitesApi = {
  /** Sites ouverts, pour les choix. */
  list: () => api<Site[]>("/sites"),
  /** Fermés compris, pour la gestion. */
  all: () => api<Site[]>("/sites?all=1"),
  get: (id: string) => api<SiteDetail>(`/sites/${id}`),
  overview: (id: string) => api<SiteOverview>(`/sites/${id}/overview`),
  scores: (months = 6) => api<{ rules: ScoreRules; sites: SiteScore[] }>(`/sites/scores?months=${months}`),
  create: (b: SiteForm) => send<SiteDetail>("", "POST", b),
  update: (id: string, b: Partial<SiteForm>) => send<SiteDetail>(`/${id}`, "PATCH", b),
  closing: (id: string) => api<ClosingCheck>(`/sites/${id}/closing`),
  close: (id: string, reason: string) => send<SiteDetail>(`/${id}/close`, "POST", { reason }),
  reopen: (id: string) => send<SiteDetail>(`/${id}/reopen`, "POST"),
  addZone: (id: string, name: string, kind: ZoneKind) => send<SiteDetail>(`/${id}/zones`, "POST", { name, kind }),
  updateZone: (id: string, zoneId: string, name: string, kind: ZoneKind) => send<SiteDetail>(`/${id}/zones/${zoneId}`, "PATCH", { name, kind }),
  removeZone: (id: string, zoneId: string) => send<SiteDetail>(`/${id}/zones/${zoneId}`, "DELETE"),
  setPlan: (id: string, image: Blob) => {
    const f = new FormData();
    f.append("file", image, image.type === "image/png" ? "plan.png" : "plan.jpg");
    return api<SiteDetail>(`/sites/${id}/plan`, { method: "POST", body: f });
  },
  removePlan: (id: string) => send<SiteDetail>(`/${id}/plan`, "DELETE"),
  setLayout: (id: string, zones: { id: string; x: number; y: number }[], markers: PlanMarker[]) => send<SiteDetail>(`/${id}/layout`, "PUT", { zones, markers }),
};
