import { downloadPdf } from "./actions";
import { api } from "./api";
import type { Severity } from "./incidents";
import type { WorkRisk } from "./weather";

export type PermitType = "hot_work" | "confined_space" | "height" | "excavation" | "electrical" | "lifting" | "cold_work";
export type PermitStatus = "requested" | "hse_review" | "approved" | "active" | "suspended" | "expired" | "handed_back" | "closed" | "rejected" | "cancelled";
export interface Ref { id: string; fullName: string }
export interface GasLimits { o2Min: number; o2Max: number; lelMax: number; h2sMax: number; coMax: number }
export interface GasReading { o2: number; lel: number; h2s: number; co: number }
export interface GasTest extends GasReading { ok: boolean; problems: string[]; at: string; by: Ref | null }
export interface Check { key: string; text: string; critical: boolean; value: "" | "ok" | "na"; comment: string }
export interface CheckAnswer { key: string; value: "ok" | "na"; comment?: string }

export interface PermitRule {
  type: PermitType; label: string; hint: string; gasTest: boolean; hseApproval: boolean; isolation: boolean;
  checks: Pick<Check, "key" | "text" | "critical">[]; gasLimits: GasLimits | null;
}
export interface PermitRules { maxHours: number; gasMaxAgeMinutes: number; types: PermitRule[] }

export interface Permit {
  id: string; reference: string; type: PermitType; title: string; description: string;
  siteId: string; siteName: string | null; zoneId?: string | null; zoneName?: string | null; place: string; startAt: string; endAt: string;
  requester: Ref | null; holder: Ref | null; company: string; workers: string[]; isolations: string;
  status: PermitStatus; overdue: boolean; waitingFor: "supervisor" | "hse" | null; supervisor: Ref | null; hse: Ref | null;
  startedAt: string | null; closedAt: string | null; checks: Check[]; closing: Check[];
  gasRequired: boolean; gasLimits: GasLimits; gasTests: GasTest[]; gasReady: boolean;
  events: { event: string; at: string; by: Ref | null; comment: string }[];
  photos: { id: string; stage: "before" | "after"; url: string }[];
  createdAt: string;
  can: Record<"approve" | "reject" | "cancel" | "gasTest" | "start" | "suspend" | "resume" | "handBack" | "close" | "photo" | "reschedule", boolean>;
  /** Dangers météo prévus pendant ces travaux. */
  weather: WorkRisk[];
}
export interface PermitDetail extends Permit {
  conflicts: { id: string; reference: string; type: PermitType; title: string; place: string; startAt: string; endAt: string; status: PermitStatus; incompatible: boolean }[];
  openIncidents: { id: string; reference: string; title: string; severity: Severity }[];
}

export interface PermitForm {
  type: PermitType; title: string; description?: string; siteId: string; zoneId?: string; place: string; startAt: string; endAt: string; holderId?: string;
  company?: string; workers: string[]; isolations?: string; extraChecks?: string[];
}

export const PERMIT_TYPES: Record<PermitType, { label: string; icon: string }> = {
  hot_work: { label: "Travail à chaud", icon: "🔥" }, confined_space: { label: "Espace confiné", icon: "🕳️" }, height: { label: "Travail en hauteur", icon: "🪜" },
  excavation: { label: "Excavation", icon: "⛏️" }, electrical: { label: "Travail électrique", icon: "⚡" }, lifting: { label: "Levage", icon: "🏗️" }, cold_work: { label: "Travail à froid", icon: "🔧" },
};
/** Libellé et couleur de pastille. */
export const PERMIT_STATUS: Record<PermitStatus, [string, string]> = {
  requested: ["Attend le superviseur", "p-open"], hse_review: ["Attend le HSE", "p-open"], approved: ["Accordé", "p-done"], active: ["Travail en cours", "p-verified"],
  suspended: ["Suspendu", "p-late"], expired: ["Expiré", "p-late"], handed_back: ["Rendu, à vérifier", "p-open"], closed: ["Clos", "off"], rejected: ["Refusé", "off"], cancelled: ["Annulé", "off"],
};
export const PERMIT_EVENTS: Record<string, string> = {
  requested: "Permis demandé", supervisor_signed: "Signé par le superviseur", hse_signed: "Signé par le responsable HSE", rejected: "Refusé", cancelled: "Annulé", rescheduled: "Horaires changés",
  gas_ok: "Mesure de gaz conforme", gas_bad: "Mesure de gaz hors limites", started: "Travail commencé", suspended: "Travail arrêté", resumed: "Reprise autorisée",
  expired: "Heure de fin dépassée", lapsed: "Expiré sans être utilisé", handed_back: "Zone rendue", hand_back_refused: "Zone refusée, à remettre en état", closed: "Permis clos",
};

export const hourOf = (s: string) => new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export const spanOf = (p: { startAt: string; endAt: string }) => {
  const a = new Date(p.startAt), b = new Date(p.endAt);
  const day = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return `${day(a)}, ${hourOf(p.startAt)} – ${a.toDateString() === b.toDateString() ? "" : `${day(b)}, `}${hourOf(p.endAt)}`;
};
/** « encore 2 h 15 », « dépassé de 10 min », « dans 1 h ». */
export function timeLeft(p: Pick<Permit, "startAt" | "endAt">, now = Date.now()) {
  const text = (ms: number) => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`; };
  const start = new Date(p.startAt).getTime(), end = new Date(p.endAt).getTime();
  if (now >= end) return `dépassé de ${text(now - end)}`;
  return now < start ? `commence dans ${text(start - now)}` : `encore ${text(end - now)}`;
}

/** Même règle que le serveur, pour prévenir pendant la saisie. */
export function gasProblems(l: GasLimits, g: Partial<GasReading>): Record<keyof GasReading, boolean> {
  return {
    o2: g.o2 !== undefined && (g.o2 < l.o2Min || g.o2 > l.o2Max), lel: g.lel !== undefined && g.lel >= l.lelMax,
    h2s: g.h2s !== undefined && g.h2s >= l.h2sMax, co: g.co !== undefined && g.co >= l.coMax,
  };
}

const post = (id: string, action: string, body: object = {}) => api<PermitDetail>(`/permits/${id}/${action}`, { method: "POST", body: JSON.stringify(body) });

export const permitsApi = {
  rules: () => api<PermitRules>("/permits/types"),
  list: (state: "open" | "done") => api<Permit[]>(`/permits?state=${state}`),
  get: (id: string) => api<PermitDetail>(`/permits/${id}`),
  create: (body: PermitForm) => api<PermitDetail>("/permits", { method: "POST", body: JSON.stringify(body) }),
  approve: (id: string, comment?: string) => post(id, "approve", { comment }),
  reject: (id: string, reason: string) => post(id, "reject", { reason }),
  cancel: (id: string, comment?: string) => post(id, "cancel", { comment }),
  reschedule: (id: string, startAt: string, endAt: string, comment?: string) => post(id, "reschedule", { startAt, endAt, comment }),
  gasTest: (id: string, g: GasReading) => post(id, "gas-tests", g),
  start: (id: string, checks: CheckAnswer[]) => post(id, "start", { checks }),
  suspend: (id: string, reason: string) => post(id, "suspend", { reason }),
  resume: (id: string, comment?: string) => post(id, "resume", { comment }),
  handBack: (id: string, checks: CheckAnswer[], comment?: string) => post(id, "hand-back", { checks, comment }),
  close: (id: string, accepted: boolean, comment?: string) => post(id, "close", { accepted, comment }),
  /** Fiche à afficher sur le chantier. */
  pdf: (p: Pick<Permit, "id" | "reference">) => downloadPdf(`/permits/${p.id}/pdf`, p.reference),
};
