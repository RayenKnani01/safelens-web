import { useState, type FormEvent } from "react";
import { permitsApi, spanOf, type Permit, type PermitDetail, type PermitType } from "../lib/permits";
import {
  adviceOf, dayKey, dayText, HAZARD_ICONS, LEVELS, peakText, riskAdvice, spanText, titleOf, useWeatherCheck, type Check, type DaySummary, type Episode, type Level, type WorkRisk,
} from "../lib/weather";
import { useSend } from "./FormDialogs";
import { Modal } from "./Modal";

export const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function LevelPill({ level, children }: { level: Level; children?: string }) {
  return <span className={`wx-pill l${level}`}>{children ?? LEVELS[level]}</span>;
}

/** Case d'un jour : couleur du pire danger, température, et les dangers à surveiller. */
export function DayCell({ d }: { d: DaySummary }) {
  const seen = d.episodes.filter((e) => e.level >= Math.min(2, d.level));
  return (
    <div className={`wx-day l${d.level}`} title={seen.map((e) => `${titleOf(e)}, ${spanText(e.from, e.to)}`).join(" · ") || LEVELS[0]}>
      <strong>{Math.round(d.tempMax)}°</strong>
      <span>{d.level === 0 ? "Calme" : seen.map((e) => titleOf(e)).join(", ")}</span>
    </div>
  );
}

export function EpisodeCard({ e }: { e: Episode }) {
  return (
    <div className={`wx-episode l${e.level}`}>
      <span className="wx-icon" aria-hidden="true">{HAZARD_ICONS[e.hazard]}</span>
      <div><strong>{titleOf(e)} {spanText(e.from, e.to)}</strong><span className="muted small">{peakText(e)[0].toUpperCase() + peakText(e).slice(1)}</span><p>{adviceOf(e)}</p></div>
    </div>
  );
}

const riskDay = (r: WorkRisk) => { const d = dayText(dayKey(r.from)); return d === "Aujourd'hui" ? "aujourd'hui" : d.toLowerCase(); };

export function RiskList({ risks }: { risks: WorkRisk[] }) {
  return <ul>{risks.map((r) => <li key={r.hazard}><strong>{titleOf(r)}</strong> {riskDay(r)} {spanText(r.from, r.to)}, {peakText(r)}. {riskAdvice(r)}</li>)}</ul>;
}

/** Météo prévue sur un permis, avec le déplacement si la personne en a le droit. */
export function WeatherNotice({ p, onMove }: { p: Permit; onMove: () => void }) {
  if (!p.weather?.length) return null;
  const stop = p.weather.some((r) => r.effect === "stop");
  return (
    <div className={`notice wx-notice ${stop ? "bad" : ""}`}>
      <div><strong>{stop ? "Météo dangereuse prévue : ce travail ne doit pas se faire à ces horaires" : "Météo difficile pendant ce travail"}</strong><RiskList risks={p.weather} /></div>
      {p.can.reschedule && <button className="btn outline small" onClick={onMove}>Changer les horaires</button>}
    </div>
  );
}

const slotText = (s: { from: string; to: string }) => spanOf({ startAt: s.from, endAt: s.to });

/** Avis pendant la saisie d'un horaire. Rien tant que tout n'est pas rempli. */
export function CheckNotice({ check, onPick }: { check: Check | null; onPick: (from: string, to: string) => void }) {
  if (!check) return null;
  if (!check.known) return check.until ? <p className="muted small">La météo de ce jour n'est pas encore connue : la prévision va jusqu'au {dayText(dayKey(check.until), true).toLowerCase()}.</p> : null;
  if (!check.risks.length) return <div className="notice good">Météo : rien de gênant pour ce travail.</div>;
  const stop = check.risks.some((r) => r.effect === "stop");
  return (
    <div className={`notice wx-notice ${stop ? "bad" : ""}`}>
      <div><strong>{stop ? "Météo dangereuse prévue : ce travail ne doit pas se faire à ces horaires" : "Météo difficile à ces horaires"}</strong><RiskList risks={check.risks} /></div>
      {check.better && (
        <button type="button" className="btn outline small" onClick={() => onPick(check.better!.from, check.better!.to)}>
          {check.better.clear ? "Créneau sans risque" : "Créneau moins risqué"} : {slotText(check.better)}
        </button>
      )}
    </div>
  );
}

type Movable = Pick<Permit, "id" | "reference" | "title" | "startAt" | "endAt" | "siteId" | "status"> & { type: PermitType; can?: Permit["can"] };

export function RescheduleDialog({ permit: p, onClose, onDone }: { permit: Movable; onClose: () => void; onDone: (p: PermitDetail) => void }) {
  const [from, setFrom] = useState(localInput(new Date(p.startAt)));
  const [to, setTo] = useState(localInput(new Date(p.endAt)));
  const [comment, setComment] = useState("");
  const { busy, error, send } = useSend(onDone);
  const check = useWeatherCheck(p.type, p.siteId, from, to);
  const valid = new Date(to) > new Date(from);
  const same = +new Date(from) === +new Date(p.startAt) && +new Date(to) === +new Date(p.endAt);
  // Garder la durée quand on change le début.
  const start = (v: string) => { const length = +new Date(to) - +new Date(from); setFrom(v); if (length > 0 && v) setTo(localInput(new Date(+new Date(v) + length))); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(() => permitsApi.reschedule(p.id, new Date(from).toISOString(), new Date(to).toISOString(), comment.trim() || undefined));
  };
  return (
    <Modal title="Changer les horaires" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small">{p.title} · {p.reference}<br />Prévu : {spanOf(p)}</p>
        <div className="half-fields">
          <label>Début<input type="datetime-local" value={from} onChange={(e) => start(e.target.value)} required /></label>
          <label>Fin<input type="datetime-local" value={to} min={from} onChange={(e) => setTo(e.target.value)} required /></label>
        </div>
        <CheckNotice check={check} onPick={(a, b) => { setFrom(localInput(new Date(a))); setTo(localInput(new Date(b))); }} />
        <label>Remarque (facultatif)<input value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} placeholder="Exemple : trop de vent l'après-midi" /></label>
        <p className="muted small">Le demandeur et le responsable des travaux sont prévenus.</p>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          <button className="btn primary" disabled={busy || !valid || same}>{busy ? "Envoi…" : "Enregistrer les horaires"}</button>
        </div>
      </form>
    </Modal>
  );
}
