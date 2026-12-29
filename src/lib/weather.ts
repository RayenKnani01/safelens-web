import { useEffect, useState } from "react";
import { api } from "./api";
import type { PermitStatus, PermitType } from "./permits";
import type { SiteKind } from "./sites";

export type Hazard = "heat" | "wind" | "sand";
/** 0 rien à signaler, 1 attention, 2 alerte, 3 danger. */
export type Level = 0 | 1 | 2 | 3;
export interface Episode {
  hazard: Hazard; level: Level; from: string; to: string; worstFrom: string; worstTo: string;
  /** °C, km/h, ou visibilité en km. */
  peak: number; work: number | null; storm: boolean;
}
export interface WorkRisk extends Episode { effect: "stop" | "care" }
export interface HourRisk {
  at: string; temp: number; feels: number; humidity: number; wind: number; gust: number; cloud: number; day: boolean; dust: number | null;
  heat: Level; windLevel: Level; sand: Level; visibility: number | null; storm: boolean; work: { light: number; moderate: number; heavy: number };
}
export interface DaySummary { day: string; level: Level; tempMax: number; gustMax: number; episodes: Episode[] }
export interface SiteWeather { siteId: string; siteName: string; kind: SiteKind; now: HourRisk | null; days: DaySummary[] }
export interface WeatherState {
  enabled: boolean; updatedAt: string | null; fresh: boolean; windLimit: number; windStop: number;
  /** Essai en cours avec la météo d'un jour passé. */
  replay: { day: string; until: string } | null;
}
export interface Overview extends WeatherState { sites: SiteWeather[] }
export interface HinderedPermit {
  id: string; reference: string; title: string; type: PermitType; place: string; status: PermitStatus; startAt: string; endAt: string; weather: WorkRisk[]; canMove: boolean;
}
export interface SiteDetail extends WeatherState, SiteWeather { hours: HourRisk[]; permits: HinderedPermit[] }
export interface Check { known: boolean; until: string | null; risks: WorkRisk[]; better: { from: string; to: string; clear: boolean } | null }
export interface SentAlert { id: string; siteId: string; siteName: string | null; hazard: Hazard; level: Level; from: string; to: string; title: string; body: string; people: number; test: boolean; sentAt: string }
export interface HeatChart { from: string; to: string; unknown: number; bands: { from: number | null; to: number | null; days: number; incidents: number; per100Days: number | null }[] }
/** Météo gardée avec un signalement. */
export interface IncidentWeather { at: string; temp: number; humidity: number; wind: number; gust: number; dust: number | null; heat: Level; windLevel: Level; sand: Level; work: { moderate: number } }

export const HAZARDS: Hazard[] = ["heat", "wind", "sand"];
export const HAZARD_LABELS: Record<Hazard, string> = { heat: "Chaleur", wind: "Vent", sand: "Sable" };
export const HAZARD_ICONS: Record<Hazard, string> = { heat: "🌡️", wind: "💨", sand: "🌫️" };
export const LEVELS: Record<Level, string> = { 0: "Rien à signaler", 1: "Attention", 2: "Alerte", 3: "Danger" };
export const levelOf = (h: HourRisk, z: Hazard): Level => (z === "heat" ? h.heat : z === "wind" ? h.windLevel : h.sand);

const TZ = "Africa/Tunis";
export const hourText = (iso: string) => `${Number(new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", timeZone: TZ }))} h`;
/** « de 11 h à 17 h ». */
export const spanText = (a: string, b: string) => {
  if (+new Date(b) - +new Date(a) >= 23 * 3_600_000) return "toute la journée";
  const end = hourText(b);
  return `de ${hourText(a)} à ${end === "0 h" ? "minuit" : end}`;
};
export const dayKey = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
export const dayText = (day: string, long = false) => {
  const today = dayKey(new Date().toISOString());
  if (day === today) return "Aujourd'hui";
  const s = new Date(`${day}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: long ? "long" : "short", day: "numeric", month: long ? "long" : "short", timeZone: "UTC" });
  return s[0].toUpperCase() + s.slice(1);
};
export const num = (v: number) => (Math.round(v * 10) / 10).toLocaleString("fr-FR");

export const titleOf = (e: Episode) =>
  e.hazard === "heat" ? (e.level === 3 ? "Chaleur dangereuse" : e.level === 2 ? "Forte chaleur" : "Chaleur")
    : e.hazard === "wind" ? (e.level === 3 ? "Vent très violent" : "Vent fort") : e.storm ? "Tempête de sable" : "Brume de sable";
export const peakText = (e: Episode) => (e.hazard === "heat" ? `jusqu'à ${num(e.peak)} °C` : e.hazard === "wind" ? `rafales jusqu'à ${num(e.peak)} km/h` : `visibilité jusqu'à ${num(e.peak)} km`);

/** Consigne pour l'équipe ; mêmes règles que les alertes du serveur. */
export function adviceOf(e: Episode): string {
  if (e.hazard === "heat") {
    if (e.level === 1) return "Pauses régulières pour les travaux les plus durs, eau à portée de main.";
    const water = "Un verre d'eau toutes les 15 à 20 minutes.";
    if (e.level === 3) return `${spanText(e.worstFrom, e.worstTo)[0].toUpperCase()}${spanText(e.worstFrom, e.worstTo).slice(1)}, reportez les travaux physiques. ${water}`;
    return `${e.work ? `Par heure : ${e.work} min de travail, ${60 - e.work} min de pause à l'ombre.` : "Au plus chaud, pas de travail physique au soleil ; pauses fréquentes à l'ombre."} ${water}`;
  }
  if (e.hazard === "wind") return `Pas de levage ni de travail en hauteur.${e.level === 3 ? " Arrimez ce qui peut s'envoler." : ""}`;
  return `Masque et lunettes fermées.${e.storm ? " Pas de levage ni de travail en hauteur, roulez au pas." : ""}${e.level === 3 ? " À l'abri si possible." : ""}`;
}
/** Ce que ce danger change pour un travail précis. */
export function riskAdvice(r: WorkRisk): string {
  if (r.effect === "stop") return r.hazard === "wind" || !r.storm ? "Travail à arrêter ou à déplacer." : "Travail à arrêter ou à déplacer, équipe à l'abri.";
  if (r.hazard === "heat") return r.work ? `Par heure : ${r.work} min de travail, ${60 - r.work} min de pause à l'ombre.` : "À faire plus tôt ou plus tard si c'est un travail physique.";
  return r.hazard === "sand" ? "Masque et lunettes fermées." : "Arrimez ce qui peut s'envoler.";
}

export const weatherApi = {
  overview: () => api<Overview>("/weather"),
  site: (id: string) => api<SiteDetail>(`/weather/sites/${id}`),
  alerts: () => api<SentAlert[]>("/weather/alerts"),
  heat: (months: number, siteId?: string) => api<HeatChart>(`/weather/heat?months=${months}${siteId ? `&siteId=${siteId}` : ""}`),
  check: (type: PermitType, siteId: string, from: string, to: string) => api<Check>(`/weather/check?${new URLSearchParams({ type, siteId, from, to })}`),
  replay: (day: string) => api<{ sent: { alerts: number; permits: number } }>("/weather/replay", { method: "POST", body: JSON.stringify({ day }) }),
  stopReplay: () => api<void>("/weather/replay", { method: "DELETE" }),
};

/** Dangers prévus pour un travail, relus quand le site, le type ou les horaires changent. */
export function useWeatherCheck(type: PermitType | null, siteId: string, from: string, to: string) {
  const [check, setCheck] = useState<Check | null>(null);
  useEffect(() => {
    setCheck(null);
    const a = new Date(from), b = new Date(to);
    if (!type || !siteId || !(b > a)) return;
    let live = true;
    const t = setTimeout(() => weatherApi.check(type, siteId, a.toISOString(), b.toISOString()).then((c) => { if (live) setCheck(c); }).catch(() => undefined), 300);
    return () => { live = false; clearTimeout(t); };
  }, [type, siteId, from, to]);
  return check;
}
