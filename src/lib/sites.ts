import { api } from "./api";

export type SiteKind = "field" | "offshore" | "terminal" | "plant" | "refinery" | "office";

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
}

export const SITE_KIND_LABELS: Record<SiteKind, string> = {
  field: "Champ", offshore: "Offshore", terminal: "Terminal", plant: "Usine gaz", refinery: "Raffinerie", office: "Bureau",
};

export const sitesApi = { list: () => api<Site[]>("/sites") };
