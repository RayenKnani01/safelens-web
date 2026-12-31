import { useCallback, useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { Link, useParams } from "react-router-dom";
import { useToast } from "../components/Toast";
import { EpisodeCard, RescheduleDialog, RiskList } from "../components/Weather";
import { PERMIT_TYPES, spanOf } from "../lib/permits";
import { dayKey, dayText, HAZARD_LABELS, HAZARDS, hourText, levelOf, LEVELS, num, weatherApi, type HinderedPermit, type SiteDetail } from "../lib/weather";
import { WeatherStatus } from "./WeatherPage";

export function SiteWeatherPage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const [s, setS] = useState<SiteDetail | null>(null);
  const [day, setDay] = useState("");
  const [moving, setMoving] = useState<HinderedPermit | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => { weatherApi.site(id).then((x) => { setS(x); setError(""); }).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { setS(null); load(); const t = setInterval(load, 120_000); return () => clearInterval(t); }, [load]);
  useLive(["weather"], load);

  if (!s) return <div className="page"><Link to="/weather" className="back">← Météo des sites</Link>{error ? <div className="alert" role="alert">{error}</div> : <p className="muted">Chargement…</p>}</div>;

  const d = s.days.find((x) => x.day === day) ?? s.days[0];
  const hours = s.hours.filter((h) => dayKey(h.at) === d?.day);
  const n = s.now;

  return (
    <div className="page">
      <Link to="/weather" className="back">← Météo des sites</Link>
      <div className="page-head">
        <div>
          <h1>{s.siteName}</h1>
          {n && <p className="muted">Maintenant : {num(n.temp)} °C, ressenti {num(n.feels)} °C, {n.humidity} % d'humidité, rafales de {Math.round(n.gust)} km/h{n.visibility !== null && n.visibility < 10 ? `, visibilité ${num(n.visibility)} km` : ""}.</p>}
        </div>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      <WeatherStatus w={s} onChange={load} />

      {s.permits.length > 0 && (
        <section className="card stack">
          <h2>Permis gênés par la météo</h2>
          {s.permits.map((p) => (
            <div key={p.id} className={`notice wx-notice ${p.weather.some((r) => r.effect === "stop") ? "bad" : ""}`}>
              <div><Link to={`/permits/${p.id}`}>{p.title}</Link> <span className="muted small">{PERMIT_TYPES[p.type].label} · {p.place} · {spanOf(p)}</span><RiskList risks={p.weather} /></div>
              {p.canMove && <button className="btn outline small" onClick={() => setMoving(p)}>Changer les horaires</button>}
            </div>
          ))}
        </section>
      )}

      <div className="wx-days" role="tablist" aria-label="Jour">
        {s.days.map((x) => (
          <button key={x.day} role="tab" aria-selected={x.day === d.day} className={`wx-daytab l${x.level} ${x.day === d.day ? "on" : ""}`} onClick={() => setDay(x.day)}>
            <span>{dayText(x.day)}</span><strong>{Math.round(x.tempMax)}°</strong><small>{LEVELS[x.level]}</small>
          </button>
        ))}
      </div>

      {d && (
        <section className="card stack">
          <h2>{dayText(d.day, true)}</h2>
          {d.episodes.length === 0 ? <div className="notice good">Rien à signaler : ni forte chaleur, ni vent, ni sable.</div> : <div className="wx-episodes">{d.episodes.map((e) => <EpisodeCard key={e.hazard} e={e} />)}</div>}
          <div className="table-wrap wx-hours"><table>
            <thead><tr><th>Heure</th>{hours.map((h) => <th key={h.at}>{hourText(h.at)}</th>)}</tr></thead>
            <tbody>
              <tr><th>Température</th>{hours.map((h) => <td key={h.at}>{Math.round(h.temp)}°</td>)}</tr>
              <tr><th>Rafales, km/h</th>{hours.map((h) => <td key={h.at}>{Math.round(h.gust)}</td>)}</tr>
              {HAZARDS.map((z) => <tr key={z}><th>{HAZARD_LABELS[z]}</th>{hours.map((h) => { const l = levelOf(h, z); return <td key={h.at} className={`l${l}`} title={LEVELS[l]}>{l || "·"}</td>; })}</tr>)}
              <tr><th>Travail par heure, min</th>{hours.map((h) => <td key={h.at} className={h.work.moderate < 60 ? "late" : "muted"}>{h.work.moderate}</td>)}</tr>
            </tbody>
          </table></div>
          <p className="muted small">Niveaux : 1 attention, 2 alerte, 3 danger. « Travail par heure » : minutes conseillées pour un travail modéré au soleil, le reste en pause à l'ombre (tableau NIOSH). La limite de vent d'une grue ou d'une nacelle est celle de son constructeur, si elle est plus basse que {s.windLimit} km/h.</p>
        </section>
      )}
      {moving && <RescheduleDialog permit={{ ...moving, siteId: s.siteId }} onClose={() => setMoving(null)} onDone={(p) => { setMoving(null); toast("Horaires changés", p.reference); load(); }} />}
    </div>
  );
}
