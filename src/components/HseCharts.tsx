import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { DETECTION_LABELS, TYPE_LABELS } from "../lib/incidents";
import type { StatsOverview } from "../lib/stats";

export const SEV_COLORS = { low: "#12C8A2", medium: "#FFB020", high: "#FF6A2B", critical: "#FF4D5E" } as const;
const AXIS = { fontSize: 12, fill: "#6b7280" };
const TIP = { borderRadius: 12, border: "1px solid #e6e8f0", boxShadow: "0 10px 24px rgba(14,22,54,.10)", fontSize: 13 };

/** Incidents par mois, empilés par gravité, avec la courbe des clôtures. */
export function TrendChart({ data }: { data: StatsOverview["trend"] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef0f6" />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={TIP} cursor={{ fill: "rgba(109,74,255,.06)" }} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="low" name="Faible" stackId="s" fill={SEV_COLORS.low} />
        <Bar dataKey="medium" name="Moyenne" stackId="s" fill={SEV_COLORS.medium} />
        <Bar dataKey="high" name="Élevée" stackId="s" fill={SEV_COLORS.high} />
        <Bar dataKey="critical" name="Critique" stackId="s" fill={SEV_COLORS.critical} radius={[6, 6, 0, 0]} />
        <Line type="monotone" dataKey="closed" name="Clôturés" stroke="#6D4AFF" strokeWidth={2.5} dot={{ r: 3 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function TypeChart({ data }: { data: StatsOverview["byType"] }) {
  const rows = data.map((d) => ({ name: TYPE_LABELS[d.type], count: d.count }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 34)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={120} tick={AXIS} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={TIP} cursor={{ fill: "rgba(109,74,255,.06)" }} />
        <Bar dataKey="count" name="Incidents" fill="#6D4AFF" radius={[0, 8, 8, 0]} barSize={18} label={{ position: "right", fontSize: 12, fill: "#374151" }} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Où en sont les actions correctives (les retards à part). */
export function ActionsDonut({ a }: { a: StatsOverview["kpis"]["actions"] }) {
  const data = [
    { name: "En retard", value: a.late, color: SEV_COLORS.critical },
    { name: "À faire", value: Math.max(0, a.open - a.late), color: SEV_COLORS.medium },
    { name: "À vérifier", value: a.done, color: "#6D4AFF" },
    { name: "Vérifiées", value: a.verified, color: SEV_COLORS.low },
  ].filter((d) => d.value > 0);
  if (!data.length) return <p className="muted">Aucune action corrective sur la période.</p>;
  return (
    <div className="donut">
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={2} stroke="none">
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          </Pie>
          <Tooltip contentStyle={TIP} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      <div className="donut-center"><strong>{a.total}</strong><span className="muted small">actions</span></div>
    </div>
  );
}

export function DetectionsList({ data }: { data: StatsOverview["topDetections"] }) {
  if (!data.length) return <p className="muted">Pas encore de photos analysées sur la période.</p>;
  const max = Math.max(...data.map((d) => d.count));
  return (
    <ul className="rank">
      {data.map((d) => (
        <li key={d.label}>
          <span>{DETECTION_LABELS[d.label] ?? d.label}</span>
          <div className="bar"><span className={d.label.startsWith("no_") || d.label === "fire" || d.label === "smoke" ? "v-high" : ""} style={{ width: `${(d.count / max) * 100}%` }} /></div>
          <span className="small muted">{d.count} rapport(s)</span>
        </li>
      ))}
    </ul>
  );
}
