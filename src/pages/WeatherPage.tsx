import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useLive } from "../lib/live";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { useAuth } from "../auth/AuthContext";
import { useSend } from "../components/FormDialogs";
import { Modal } from "../components/Modal";
import { useToast } from "../components/Toast";
import { DayCell, LevelPill } from "../components/Weather";
import { formatDate } from "../lib/incidents";
import { sitesApi, type Site } from "../lib/sites";
import { dayText, HAZARD_ICONS, num, weatherApi, type HeatChart, type Overview, type SentAlert, type SiteWeather, type WeatherState } from "../lib/weather";

const worst = (s: SiteWeather) => Math.max(...s.days.map((d) => d.level));

/** Prévision ancienne, ou essai en cours. */
export function WeatherStatus({ w, onChange }: { w: WeatherState; onChange: () => void }) {
  const { user } = useAuth();
  const lead = user?.role === "admin" || user?.role === "hse_manager";
  if (w.replay) {
    return (
      <div className="notice wx-notice wx-replay" role="status">
        <div><strong>Essai : météo du {new Date(`${w.replay.day}T12:00:00Z`).toLocaleDateString("fr-FR", { dateStyle: "long" })}</strong><p className="small">Affichée comme si c'était aujourd'hui, jusqu'à {new Date(w.replay.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}. Les alertes envoyées portent la mention « ESSAI ».</p></div>
        {lead && <button className="btn outline small" onClick={() => weatherApi.stopReplay().then(onChange)}>Arrêter l'essai</button>}
      </div>
    );
  }
  if (!w.enabled) return <div className="notice">La météo est désactivée sur ce serveur.</div>;
  if (!w.updatedAt) return <div className="notice">Prévision pas encore reçue. Le serveur a besoin d'internet ; il réessaie toutes les 5 minutes.</div>;
  if (!w.fresh) return <div className="notice bad"><strong>Prévision trop ancienne ({formatDate(w.updatedAt)}).</strong> Le serveur n'a plus internet : aucune alerte ne part. Fiez-vous à la météo du site.</div>;
  return null;
}

function ReplayDialog({ onClose, onDone }: { onClose: () => void; onDone: (n: number) => void }) {
  const [day, setDay] = useState("2026-07-26");
  const { busy, error, send } = useSend<{ sent: { alerts: number } }>((r) => onDone(r.sent.alerts));
  const limit = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  const days: [string, string][] = [["2026-07-26", "47 °C à El Borma"], ["2026-05-16", "Tempête de sable dans le Sud"]];
  return (
    <Modal title="Essayer avec un vrai jour passé" onClose={onClose}>
      <form className="stack" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(() => weatherApi.replay(day)); }}>
        <p className="muted">Pour voir les alertes hors saison. DerrickSafe affiche pendant une heure la météo de ce jour-là, et envoie les alertes marquées « ESSAI » aux équipes des sites.</p>
        <div className="choice">{days.map(([d, t]) => <button type="button" key={d} className={day === d ? "on" : ""} onClick={() => setDay(d)}>{t}</button>)}</div>
        <label>Jour<input type="date" min="2023-01-01" max={limit} value={day} onChange={(e) => setDay(e.target.value)} required /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end"><button type="button" className="btn ghost" onClick={onClose}>Annuler</button><button className="btn primary" disabled={busy || !day}>{busy ? "Chargement…" : "Lancer l'essai"}</button></div>
      </form>
    </Modal>
  );
}

const bandLabel = (b: HeatChart["bands"][number]) => (b.from === null ? `moins de ${b.to} °C` : b.to === null ? `${b.from} °C et plus` : `${b.from} à ${b.to} °C`);

function HeatPanel() {
  const [months, setMonths] = useState(12);
  const [siteId, setSiteId] = useState("");
  const [sites, setSites] = useState<Site[]>([]);
  const [data, setData] = useState<HeatChart | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { sitesApi.list().then(setSites).catch(() => undefined); }, []);
  useEffect(() => { setData(null); weatherApi.heat(months, siteId || undefined).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)); }, [months, siteId]);
  const rows = (data?.bands ?? []).map((b) => ({ ...b, name: bandLabel(b), rate: b.per100Days ?? 0 }));
  const total = rows.reduce((n, r) => n + r.incidents, 0);
  return (
    <section className="card stack">
      <div className="card-head">
        <h2>Signalements pour 100 jours, selon la chaleur du jour</h2>
        <div className="row-end">
          <select aria-label="Site" value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">Tous les sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <div className="seg" role="group" aria-label="Période">{[3, 6, 12].map((m) => <button key={m} className={months === m ? "on" : ""} onClick={() => setMonths(m)}>{m} mois</button>)}</div>
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {!data ? !error && <p className="muted">Chargement…</p> : total === 0 ? <div className="empty">Aucun signalement rattaché à un site sur cette période.</div> : (
        <>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={rows} margin={{ top: 24, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7EEF0" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#51686F" }} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: "rgba(109,74,255,.06)" }} content={({ payload }) => {
                const r = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                return r ? <div className="wx-tip"><strong>{r.name}</strong><br />{r.incidents} signalement{r.incidents > 1 && "s"} sur {r.days} jour{r.days > 1 && "s"} de site</div> : null;
              }} />
              <Bar dataKey="rate" fill="#FF6B1A" radius={[8, 8, 0, 0]} maxBarSize={84} isAnimationActive={false}><LabelList dataKey="rate" position="top" formatter={(v: unknown) => num(Number(v))} style={{ fontSize: 13, fontWeight: 700, fill: "#0E1636" }} /></Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="table-wrap"><table>
            <thead><tr><th>Température maximale du jour</th><th>Signalements</th><th>Jours de site</th><th>Pour 100 jours</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name[0].toUpperCase() + r.name.slice(1)}</td><td>{r.incidents}</td><td>{r.days}</td><td>{r.per100Days === null ? "—" : num(r.per100Days)}</td></tr>)}</tbody>
          </table></div>
          <p className="muted small">Un jour de site : un site pendant un jour. Seuls les sites qui ont au moins un signalement sont comptés. Avec moins de 30 jours ou de 10 signalements dans une tranche, l'écart peut être dû au hasard.{data.unknown > 0 && ` ${data.unknown} signalement(s) très récents ou sans météo ne sont pas comptés.`}</p>
        </>
      )}
    </section>
  );
}

export function WeatherPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"sites" | "sent" | "heat">("sites");
  const [w, setW] = useState<Overview | null>(null);
  const [sent, setSent] = useState<SentAlert[] | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState("");
  const lead = user?.role === "admin" || user?.role === "hse_manager";

  const load = useCallback(() => {
    weatherApi.overview().then((x) => { setW(x); setError(""); }).catch((e) => setError(e.message));
    weatherApi.alerts().then(setSent).catch(() => undefined);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 120_000); return () => clearInterval(t); }, [load]);
  useLive(["weather"], load);

  // Mes sites d'abord, puis les plus exposés.
  const mine = new Set(user?.siteIds ?? []);
  const sites = [...(w?.sites ?? [])].sort((a, b) => Number(mine.has(b.siteId)) - Number(mine.has(a.siteId)) || worst(b) - worst(a) || a.siteName.localeCompare(b.siteName, "fr"));
  const days = w?.sites[0]?.days.map((d) => d.day) ?? [];

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Météo des sites</h1><p className="muted">Les équipes sont prévenues environ 3 heures avant la chaleur, le vent ou le sable. C'est une prévision : le responsable du site décide.</p></div>
        {lead && w?.enabled && !w.replay && <button className="btn outline" onClick={() => setTesting(true)}>Essayer avec un jour passé</button>}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {w && <WeatherStatus w={w} onChange={load} />}
      <div className="tabs">
        <button className={`tab ${tab === "sites" ? "active" : ""}`} onClick={() => setTab("sites")}>Les 5 prochains jours</button>
        <button className={`tab ${tab === "sent" ? "active" : ""}`} onClick={() => setTab("sent")}>Alertes envoyées{sent?.length ? ` (${sent.length})` : ""}</button>
        <button className={`tab ${tab === "heat" ? "active" : ""}`} onClick={() => setTab("heat")}>Signalements et chaleur</button>
      </div>
      {tab === "sites" && (w === null ? !error && <p className="muted">Chargement…</p> : sites.length > 0 && (
        <div className="card table-wrap">
          <table className="wx-table">
            <thead><tr><th>Site</th><th>Maintenant</th>{days.map((d) => <th key={d}>{dayText(d)}</th>)}</tr></thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s.siteId} className="clickable" onClick={() => navigate(`/weather/${s.siteId}`)}>
                  <td><Link to={`/weather/${s.siteId}`} className="title-link" onClick={(e) => e.stopPropagation()}>{s.siteName}</Link>{mine.has(s.siteId) && <span className="tag">votre site</span>}</td>
                  <td className="nowrap small">{s.now ? <><strong>{Math.round(s.now.temp)} °C</strong><br /><span className="muted">rafales {Math.round(s.now.gust)} km/h</span></> : "—"}</td>
                  {s.days.map((d) => <td key={d.day}><DayCell d={d} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {tab === "sent" && (sent === null ? <p className="muted">Chargement…</p> : sent.length === 0 ? <div className="card empty">Aucune alerte envoyée pour l'instant.</div> : (
        <div className="card table-wrap"><table>
          <thead><tr><th>Alerte</th><th>Site</th><th>Envoyée</th><th>Personnes prévenues</th></tr></thead>
          <tbody>{sent.map((a) => (
            <tr key={a.id}><td><strong>{HAZARD_ICONS[a.hazard]} {a.title}</strong>{a.test && <span className="tag">essai</span>}<div className="muted small">{a.body}</div></td><td>{a.siteName ?? "—"}</td><td className="nowrap small">{formatDate(a.sentAt)}</td><td>{a.people}</td></tr>
          ))}</tbody>
        </table></div>
      ))}
      {tab === "heat" && <HeatPanel />}
      {tab === "sites" && w && w.sites.length > 0 && (
        <div className="wx-legend small muted">
          <LevelPill level={1} /> pauses pour les travaux durs <LevelPill level={2} /> pauses imposées, ou levage et hauteur arrêtés dès {w.windLimit} km/h de rafales <LevelPill level={3} /> travaux à reporter
          <span className="wx-credit">Prévisions <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>, poussière CAMS (CC BY 4.0){w.updatedAt && ` · mise à jour ${formatDate(w.updatedAt)}`}</span>
        </div>
      )}
      {testing && <ReplayDialog onClose={() => setTesting(false)} onDone={(n) => { setTesting(false); toast("Essai lancé", n ? `${n} alerte${n > 1 ? "s" : ""} envoyée${n > 1 ? "s" : ""}` : "Aucune alerte ce jour-là"); load(); }} />}
    </div>
  );
}
