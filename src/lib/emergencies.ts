import { useEffect, useState } from "react";
import { api, type Role } from "./api";
import { useLive } from "./live";
import type { Site } from "./sites";

export type PersonStatus = "help" | "waiting" | "safe" | "away";
export type DangerKind = "unknown" | "fire" | "gas" | "injury" | "other";
interface Ref { id: string; fullName: string }
/** Issue de secours, à sa place sur le plan du site (de 0 à 1). */
export interface ExitSpot { label: string; x: number; y: number }
export interface Position { lat: number; lng: number; accuracy: number | null; at: string }

export interface Emergency {
  id: string; reference: string; siteId: string; siteName: string | null; assemblyPoint: string; emergencyPhone: string;
  type: "sos" | "evacuation"; drill: boolean; kind: DangerKind; message: string; active: boolean;
  /** Tout le monde doit sortir ; faux pour un SOS seul. */
  evacuate: boolean;
  /** Lancée par l'analyse d'un rapport, sans décision d'un responsable. */
  auto: boolean;
  /** Issues à ne pas prendre. */
  avoid: ExitSpot[];
  startedBy: Ref | null; startedAt: string; position: Position | null;
  counts: Record<PersonStatus, number> & { total: number };
  mine: PersonStatus | null; reminders: number;
  closedAt: string | null; closedBy: Ref | null; outcome: "" | "resolved" | "false_alarm" | "interrupted"; comment: string;
  /** Secondes pour que tout le monde ait répondu. */
  completeAfter: number | null;
  can: { lead: boolean; falseAlarm: boolean };
}
export interface RollCallPerson {
  user: Ref; role: Role | null; status: PersonStatus; at: string | null; by: Ref | null; note: string; position: Position | null;
  /** Son téléphone sonne même DerrickSafe fermé. */
  reachable: boolean | null;
}
export interface EmergencyDetail extends Emergency {
  people: RollCallPerson[];
  events: { event: string; at: string; by: Ref | null; target: Ref | null; comment: string }[];
}
export interface SiteReadiness {
  siteId: string; siteName: string; assemblyPoint: string; emergencyPhone: string;
  people: { user: Ref; role: Role; reachable: boolean }[];
}

export const PERSON_STATUS: Record<PersonStatus, string> = { help: "Besoin d'aide", waiting: "Sans réponse", safe: "En sécurité", away: "Pas sur le site" };
export const STATUS_ORDER: PersonStatus[] = ["help", "waiting", "safe", "away"];
export const DANGERS: Record<DangerKind, string> = { unknown: "Danger à préciser", fire: "Feu", gas: "Gaz", injury: "Blessé", other: "Autre danger" };
export const OUTCOMES: Record<Emergency["outcome"], string> = { "": "En cours", resolved: "Terminée", false_alarm: "Fausse alerte", interrupted: "Arrêté par une vraie alerte" };

export const titleOf = (e: Pick<Emergency, "drill" | "evacuate">) => (e.drill ? "Exercice" : e.evacuate ? "Évacuation" : "SOS");
export const sameSpot = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1e-4 && Math.abs(a.y - b.y) < 1e-4;
const spots = (l: { x: number; y: number }[]) => l.map(({ x, y }) => ({ x, y }));
export const answeredOf = (e: Pick<Emergency, "counts">) => e.counts.total - e.counts.waiting;
/** « 45 s », « 2 min 10 s ». */
export const spent = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);
export const since = (iso: string, now = Date.now()) => {
  const m = Math.floor((now - new Date(iso).getTime()) / 60_000);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.floor(m / 60)} h` : new Date(iso).toLocaleDateString("fr-FR");
};

const post = <T = EmergencyDetail>(path: string, body: object = {}) => api<T>(`/emergencies${path}`, { method: "POST", body: JSON.stringify(body) });

export const emergenciesApi = {
  active: () => api<Emergency[]>("/emergencies/active"),
  history: () => api<Emergency[]>("/emergencies"),
  get: (id: string) => api<EmergencyDetail>(`/emergencies/${id}`),
  sites: () => api<SiteReadiness[]>("/emergencies/sites"),
  updateSite: (id: string, body: { assemblyPoint: string; emergencyPhone: string }) => api<Site>(`/emergencies/sites/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  evacuate: (siteId: string, drill: boolean, kind: DangerKind, message: string, avoid: { x: number; y: number }[]) => post("", { type: "evacuation", siteId, drill, kind, message, avoid: spots(avoid) }),
  exits: (id: string, avoid: { x: number; y: number }[]) => post(`/${id}/details`, { avoid: spots(avoid) }),
  answer: (id: string, status: PersonStatus) => post(`/${id}/answer`, { status }),
  answerFor: (id: string, userId: string, status: PersonStatus) => post(`/${id}/people/${userId}`, { status }),
  remind: (id: string) => post(`/${id}/remind`),
  close: (id: string, outcome: "resolved" | "false_alarm", comment: string) => post(`/${id}/close`, { outcome, comment }),
};

/** Alertes en cours, en direct sur toutes les pages ; relues aussi toutes les 10 secondes, au cas où la liaison serait coupée. */
export function useActiveEmergencies() {
  const [list, setList] = useState<Emergency[]>([]);
  useEffect(() => {
    const load = () => { emergenciesApi.active().then(setList).catch(() => undefined); };
    load();
    const t = setInterval(load, 10_000);
    window.addEventListener("safelens:emergencies", load);
    return () => { clearInterval(t); window.removeEventListener("safelens:emergencies", load); };
  }, []);
  useLive(["emergencies"], refreshEmergencies);
  return list;
}
export const refreshEmergencies = () => window.dispatchEvent(new Event("safelens:emergencies"));
