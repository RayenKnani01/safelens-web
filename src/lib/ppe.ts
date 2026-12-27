import { api, type User } from "./api";

export type IssueStatus = "requested" | "refused" | "cancelled" | "given" | "held" | "returned" | "worn" | "lost";
export type UnitState = "ok" | "due" | "overdue" | "out";
export interface PpeItem {
  key: string; label: string; sizes: string[]; tracked: boolean; reusable: boolean; renewMonths: number | null; checkMonths: number | null; advice: string;
}
interface Place { siteId: string; siteName: string | null }
export interface StockLine extends Place {
  id: string; item: string; size: string; quantity: number; min: number; low: boolean; perMonth: number; daysLeft: number | null; toOrder: number;
}
export interface StockDetail extends StockLine {
  history: { kind: "received" | "given" | "returned" | "counted"; delta: number; after: number; at: string; by: { fullName: string } | null; who: string; comment: string }[];
}
export interface UnitLine extends Place {
  id: string; item: string; serial: string; state: UnitState; nextCheckAt: string | null; holderName: string | null;
  lastCheck: { at: string; by: { fullName: string } | null; ok: boolean; comment: string } | null;
}
export interface IssueLine extends Place {
  id: string; item: string; size: string; quantity: number; status: IssueStatus; reason: "new" | "worn" | "lost" | "size"; note: string; holderId: string | null; holderName: string;
  serial: string; requestedAt: string | null; givenAt: string | null; givenBy: { fullName: string } | null; replaceAt: string | null; due: boolean;
}
export interface Missing extends Place { item: string; reports: number; inStock: number }
export interface Overview { stock: StockLine[]; units: UnitLine[]; issues: IssueLine[]; missing: Missing[] }
export interface GiveForm {
  requestId?: string; siteId?: string; item?: string; size?: string; quantity?: number; holderId?: string; holderName?: string; unitId?: string; replaceAt?: string;
}

export const REASONS: Record<IssueLine["reason"], string> = { new: "Premier équipement", worn: "Usé ou abîmé", lost: "Perdu", size: "Mauvaise taille" };
export const MOVES: Record<StockDetail["history"][number]["kind"], string> = { received: "Livraison", given: "Remis", returned: "Rendu", counted: "Inventaire" };
export const UNIT_STATES: Record<UnitState, [string, string]> = {
  ok: ["Contrôle à jour", "p-verified"], due: ["Contrôle bientôt", "p-open"], overdue: ["À contrôler", "p-late"], out: ["Hors service", "off"],
};

/** Gère le stock de ce site : même règle que le serveur. */
export const manages = (user: User | null, siteId: string) =>
  user?.role === "hse_manager" || (user?.role === "supervisor" && (!user.siteIds?.length || user.siteIds.includes(siteId)));
export const dayOf = (s: string | null) => (s ? new Date(s).toLocaleDateString("fr-FR") : "—");

const post = <T>(path: string, body: object = {}) => api<T>(`/ppe${path}`, { method: "POST", body: JSON.stringify(body) });
export const ppeApi = {
  catalog: () => api<{ items: PpeItem[] }>("/ppe/catalog").then((r) => r.items),
  overview: (siteId: string) => api<Overview>(`/ppe/overview${siteId ? `?siteId=${siteId}` : ""}`),
  stock: (id: string) => api<StockDetail>(`/ppe/stock/${id}`),
  receive: (b: { siteId: string; item: string; size?: string; quantity: number; comment?: string }) => post<StockLine>("/stock/receive", b),
  count: (id: string, quantity: number, comment: string) => post<StockLine>(`/stock/${id}/count`, { quantity, comment }),
  setMin: (id: string, min: number) => api<StockLine>(`/ppe/stock/${id}`, { method: "PATCH", body: JSON.stringify({ min }) }),
  refuse: (id: string, reason: string) => post<IssueLine>(`/requests/${id}/refuse`, { reason }),
  give: (b: GiveForm & { clientUuid?: string }) => post<IssueLine>("/issues", b),
  giveBack: (id: string, state: "good" | "worn" | "lost", comment: string) => post<IssueLine>(`/issues/${id}/return`, { state, comment: comment || undefined }),
  addUnit: (b: { siteId: string; item: string; serial: string; lastCheckAt?: string }) => post<UnitLine>("/units", b),
  check: (id: string, ok: boolean, comment: string) => post<UnitLine>(`/units/${id}/checks`, { ok, comment: comment || undefined }),
};
