import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useMemo } from "react";
import { MapContainer, Marker, TileLayer, Tooltip } from "react-leaflet";
import { useNavigate } from "react-router-dom";
import type { Severity, SiteSummary } from "../lib/incidents";
import { SITE_KIND_LABELS, type Site } from "../lib/sites";

const SEV_COLOR: Record<Severity, string> = { low: "#12C8A2", medium: "#FFB020", high: "#FF6A2B", critical: "#FF4D5E" };

/** Carte de la Tunisie : un repère par site, taille = incidents ouverts, couleur = gravité ouverte la plus haute. */
export function SitesMap({ sites, summary }: { sites: Site[]; summary: SiteSummary[] }) {
  const navigate = useNavigate();
  const bySite = useMemo(() => new Map(summary.map((s) => [s.siteId, s])), [summary]);

  return (
    <MapContainer
      className="sites-map"
      center={[34.0, 9.6]}
      zoom={6}
      minZoom={5}
      maxBounds={[[29.5, 6.5], [38.2, 13]]}
      scrollWheelZoom={false}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        subdomains="abcd"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      {sites.filter((s) => s.lat != null && s.lng != null).map((s) => {
        const sum = bySite.get(s.id);
        const open = sum?.open ?? 0;
        const color = sum?.maxOpenSeverity ? SEV_COLOR[sum.maxOpenSeverity] : "#9AA1BE";
        const size = open ? Math.min(54, 30 + open * 4) : 22;
        const icon = L.divIcon({
          className: "site-pin",
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `<span class="pin ${sum?.criticalOpen ? "pulse" : ""}" style="--c:${color};width:${size}px;height:${size}px">${open || ""}</span>`,
        });
        return (
          <Marker key={s.id} position={[s.lat!, s.lng!]} icon={icon}
            eventHandlers={{ click: () => navigate(`/incidents?siteId=${s.id}`) }}>
            <Tooltip direction="top" offset={[0, -size / 2]}>
              <strong>{s.name}</strong><br />
              {SITE_KIND_LABELS[s.kind]}{s.operator ? ` · ${s.operator}` : ""}<br />
              {sum ? `${sum.open} ouvert(s) · ${sum.toValidate} à valider · ${sum.total} au total` : "Aucun incident"}
              {s.approximate && <><br /><em>Position approximative</em></>}
            </Tooltip>
          </Marker>
        );
      })}
    </MapContainer>
  );
}
