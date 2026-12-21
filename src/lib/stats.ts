import { api, ApiError, tokenStore } from "./api";
import type { IncidentStatus, IncidentType, Severity } from "./incidents";

export interface StatsOverview {
  period: { from: string; to: string; months: number };
  kpis: {
    total: number; open: number; critical: number; closed: number; toValidate: number;
    avgCloseDays: number | null; avgValidationHours: number | null; aiAcceptancePct: number | null;
    actions: { total: number; open: number; done: number; verified: number; late: number; latePct: number | null; avgCompleteDays: number | null };
  };
  trend: { month: string; label: string; total: number; critical: number; high: number; medium: number; low: number; closed: number }[];
  byType: { type: IncidentType; count: number }[];
  bySeverity: { severity: Severity; count: number }[];
  byStatus: { status: IncidentStatus; count: number }[];
  bySite: { siteId: string | null; siteName: string | null; total: number; open: number }[];
  topDetections: { label: string; count: number }[];
}

export const statsApi = {
  overview: (months: number, siteId?: string) =>
    api<StatsOverview>(`/incidents/stats/overview?months=${months}${siteId ? `&siteId=${siteId}` : ""}`),
};

/** Télécharge un fichier protégé par le jeton (PDF, Excel). */
export async function downloadFile(path: string, fallbackName: string) {
  const token = tokenStore.get();
  const res = await fetch(`/api${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, `Téléchargement impossible (${res.status})`);
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
