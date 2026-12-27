import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { actionsApi, type Assignee } from "../lib/actions";
import {
  gasProblems, hourOf, PERMIT_TYPES, permitsApi, spanOf, type Check, type CheckAnswer, type GasReading, type Permit, type PermitDetail, type PermitRules, type PermitType,
} from "../lib/permits";
import type { Site } from "../lib/sites";
import { AssigneeOptions } from "./AssigneeOptions";
import { Modal } from "./Modal";

/** Envoi avec son attente et son erreur ; ferme la fenêtre si tout va bien. */
function useSend(onDone: (p: PermitDetail) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (fn: () => Promise<PermitDetail>) => {
    setBusy(true);
    setError("");
    try { onDone(await fn()); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return { busy, error, send };
}

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Demande de permis ; `copy` reprend un permis terminé pour un nouveau poste. */
export function PermitFormDialog({ sites, copy, onClose, onDone }: { sites: Site[]; copy?: Permit | null; onClose: () => void; onDone: (p: PermitDetail) => void }) {
  const { user } = useAuth();
  const [rules, setRules] = useState<PermitRules | null>(null);
  const [people, setPeople] = useState<Assignee[]>([]);
  const [type, setType] = useState<PermitType | null>(copy?.type ?? null);
  const [f, setF] = useState(() => {
    const start = new Date(Math.ceil(Date.now() / 900_000) * 900_000);
    return {
      title: copy?.title ?? "", description: copy?.description ?? "", siteId: copy?.siteId ?? "", place: copy?.place ?? "", startAt: localInput(start),
      endAt: localInput(new Date(start.getTime() + 8 * 3_600_000)), holderId: copy?.holder?.id ?? user!.id, company: copy?.company ?? "",
      workers: (copy?.workers ?? []).join("\n"), isolations: copy?.isolations ?? "",
      extra: (copy?.checks ?? []).filter((c) => c.key.startsWith("extra_")).map((c) => c.text).join("\n"),
    };
  });
  const { busy, error, send } = useSend(onDone);
  useEffect(() => {
    permitsApi.rules().then(setRules).catch(() => undefined);
    actionsApi.assignees().then(setPeople).catch(() => undefined);
  }, []);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const rule = rules?.types.find((r) => r.type === type);
  const missing = [
    !type && "le type de travail", f.title.trim().length < 5 && "le travail à faire", !f.siteId && "le site", f.place.trim().length < 2 && "le lieu exact",
    !(f.startAt && f.endAt) && "les horaires", !lines(f.workers).length && "les intervenants", rule?.isolation && !f.isolations.trim() && "les consignations",
  ].filter(Boolean);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(() => permitsApi.create({
      type: type!, title: f.title, description: f.description, siteId: f.siteId, place: f.place, holderId: f.holderId, company: f.company, isolations: f.isolations,
      startAt: new Date(f.startAt).toISOString(), endAt: new Date(f.endAt).toISOString(), workers: lines(f.workers), extraChecks: lines(f.extra),
    }));
  };

  return (
    <Modal title={copy ? `Redemander ${copy.reference}` : "Demander un permis"} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        <div className="type-grid" role="group" aria-label="Type de travail">
          {(rules?.types ?? []).map((r) => (
            <button type="button" key={r.type} aria-pressed={type === r.type} className={type === r.type ? "on" : ""} onClick={() => setType(r.type)}>
              <span>{PERMIT_TYPES[r.type].icon} <strong>{r.label}</strong></span><small>{r.hint}</small>
            </button>
          ))}
        </div>
        {rule && (
          <div className="notice">
            {rule.hseApproval ? "Deux signatures : superviseur du site, puis responsable HSE." : "Une signature : superviseur du site."}
            {rule.gasTest && " Mesure de gaz obligatoire avant de commencer."} {rule.checks.length} précautions à confirmer sur place.
          </div>
        )}
        <label>Travail à faire<input value={f.title} onChange={set("title")} maxLength={150} placeholder="Soudure du support de la ligne 6 pouces" /></label>
        <div className="half-fields">
          <label>Site<select value={f.siteId} onChange={set("siteId")}><option value="">Choisir…</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label>Lieu exact<input value={f.place} onChange={set("place")} maxLength={120} placeholder="Rack R-4, près du séparateur S-201" /></label>
          <label>Début<input type="datetime-local" value={f.startAt} onChange={set("startAt")} /></label>
          <label>Fin ({rules?.maxHours ?? 12} h au plus)<input type="datetime-local" value={f.endAt} min={f.startAt} onChange={set("endAt")} /></label>
          <label>
            Responsable des travaux
            <select value={f.holderId} onChange={set("holderId")}>
              {!people.some((p) => p.id === user!.id) && <option value={user!.id}>{user!.fullName}</option>}
              <AssigneeOptions people={people} siteId={f.siteId} />
            </select>
          </label>
          <label>Entreprise extérieure (facultatif)<input value={f.company} onChange={set("company")} maxLength={120} /></label>
        </div>
        <label>Intervenants, un par ligne<textarea rows={3} value={f.workers} onChange={set("workers")} placeholder={"Ali Trabelsi\nKarim Ayari"} /></label>
        {rule?.isolation && <label>Consignations<textarea rows={2} value={f.isolations} onChange={set("isolations")} maxLength={1000} placeholder="Vanne V-31 fermée, cadenas 14 ; disjoncteur D-7 ouvert et étiqueté" /></label>}
        <label>Précautions en plus, une par ligne (facultatif)<textarea rows={2} value={f.extra} onChange={set("extra")} placeholder="Bâche anti-étincelles au-dessus du caniveau" /></label>
        <label>Détails (facultatif)<textarea rows={2} value={f.description} onChange={set("description")} maxLength={2000} /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        {missing.length > 0 && <p className="muted small">Il manque : {missing.join(", ")}.</p>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={busy || missing.length > 0}>{busy ? "Envoi…" : "Demander le permis"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Signer, refuser, arrêter, reprendre, annuler : un texte et un bouton. */
export function TextDialog({ title, label, hint, action, danger, required, onSend, onClose, onDone }: {
  title: string; label: string; hint?: string; action: string; danger?: boolean; required?: boolean;
  onSend: (text: string) => Promise<PermitDetail>; onClose: () => void; onDone: (p: PermitDetail) => void;
}) {
  const [text, setText] = useState("");
  const { busy, error, send } = useSend(onDone);
  return (
    <Modal title={title} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(() => onSend(text.trim())); }}>
        {hint && <p className="muted small">{hint}</p>}
        <label>{label}{!required && " (facultatif)"}<textarea rows={3} autoFocus maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          <button className={`btn ${danger ? "outline danger" : "primary"}`} disabled={busy || (required && text.trim().length < 3)}>{busy ? "Envoi…" : action}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Chaque précaution se confirme une par une ; un point obligatoire n'a pas de « sans objet ». */
export function ChecksDialog({ title, intro, items, action, onSend, onClose, onDone }: {
  title: string; intro: string; items: Check[]; action: string;
  onSend: (checks: CheckAnswer[]) => Promise<PermitDetail>; onClose: () => void; onDone: (p: PermitDetail) => void;
}) {
  const [a, setA] = useState<Record<string, { value: "ok" | "na"; comment: string }>>({});
  const { busy, error, send } = useSend(onDone);
  const done = items.filter((c) => a[c.key] && (a[c.key].value === "ok" || a[c.key].comment.trim())).length;
  const put = (key: string, value: "ok" | "na", comment = "") => setA({ ...a, [key]: { value, comment } });
  return (
    <Modal title={title} onClose={onClose}>
      <div className="stack">
        <p className="muted small">{intro}</p>
        {items.map((c) => {
          const v = a[c.key];
          return (
            <div key={c.key} className={`check-ask ${v ? "done" : ""}`}>
              <div>
                <span>{c.text}{c.critical && <span className="tag">obligatoire</span>}</span>
                <span className="choice">
                  <button type="button" className={v?.value === "ok" ? "on" : ""} aria-pressed={v?.value === "ok"} onClick={() => put(c.key, "ok")}>Fait</button>
                  {!c.critical && <button type="button" className={v?.value === "na" ? "on na" : ""} aria-pressed={v?.value === "na"} onClick={() => put(c.key, "na", v?.comment)}>Sans objet</button>}
                </span>
              </div>
              {v?.value === "na" && <input autoFocus aria-label={`Pourquoi sans objet : ${c.text}`} placeholder="Pourquoi ?" maxLength={300} value={v.comment} onChange={(e) => put(c.key, "na", e.target.value)} />}
            </div>
          );
        })}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          <button className="btn primary" disabled={busy || done < items.length} onClick={() => send(() => onSend(items.map((c) => ({ key: c.key, value: a[c.key].value, comment: a[c.key].comment || undefined }))))}>
            {busy ? "Envoi…" : done < items.length ? `${done} / ${items.length} confirmés` : action}
          </button>
        </div>
      </div>
    </Modal>
  );
}

const GAS: [keyof GasReading, string, string][] = [["o2", "Oxygène", "%"], ["lel", "Explosif", "% LIE"], ["h2s", "H2S", "ppm"], ["co", "CO", "ppm"]];

export function GasDialog({ permit, onClose, onDone }: { permit: Permit; onClose: () => void; onDone: (p: PermitDetail) => void }) {
  const [v, setV] = useState<Record<keyof GasReading, string>>({ o2: "", lel: "", h2s: "", co: "" });
  const { busy, error, send } = useSend(onDone);
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() && Number.isFinite(n) && n >= 0 ? n : undefined; };
  const g = { o2: num(v.o2), lel: num(v.lel), h2s: num(v.h2s), co: num(v.co) };
  const l = permit.gasLimits;
  const bad = gasProblems(l, g);
  const full = GAS.every(([k]) => g[k] !== undefined);
  const limit: Record<keyof GasReading, string> = { o2: `${l.o2Min} à ${l.o2Max}`, lel: `< ${l.lelMax}`, h2s: `< ${l.h2sMax}`, co: `< ${l.coMax}` };
  const any = Object.values(bad).some(Boolean);
  return (
    <Modal title="Mesure de gaz" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(() => permitsApi.gasTest(permit.id, g as GasReading)); }}>
        <p className="muted small">Recopiez l'écran du détecteur, à l'endroit exact du travail.</p>
        <div className="gas-grid">
          {GAS.map(([k, label, unit], i) => (
            <label key={k}>{label} ({unit})
              <input inputMode="decimal" autoFocus={i === 0} className={bad[k] ? "bad" : ""} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
              <small className={bad[k] ? "late" : "muted"}>{limit[k].replace(/\./g, ",")}</small>
            </label>
          ))}
        </div>
        {any && <div className="notice bad"><strong>Hors limites.</strong> {permit.status === "active" ? "Le travail sera arrêté et le HSE prévenu. Faites sortir l'équipe maintenant." : "Le travail ne peut pas commencer."}</div>}
        {full && !any && <div className="notice good">Mesure conforme.</div>}
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn ghost" onClick={onClose}>Retour</button>
          <button className={`btn ${any ? "outline danger" : "primary"}`} disabled={busy || !full}>{busy ? "Envoi…" : "Enregistrer"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Le superviseur va voir la zone, puis la reprend ou renvoie le responsable. */
export function CloseDialog({ permit, onClose, onDone }: { permit: Permit; onClose: () => void; onDone: (p: PermitDetail) => void }) {
  const [text, setText] = useState("");
  const { busy, error, send } = useSend(onDone);
  return (
    <Modal title="Vérifier la zone" onClose={onClose}>
      <div className="stack">
        <p className="muted small">Allez voir {permit.place} avant de répondre. {permit.holder?.fullName} l'a déclarée propre et sûre.</p>
        <label>Remarque (obligatoire si vous refusez)<textarea rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="row-end">
          <button type="button" className="btn outline danger" disabled={busy || text.trim().length < 3} onClick={() => send(() => permitsApi.close(permit.id, false, text.trim()))}>Zone à reprendre</button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => send(() => permitsApi.close(permit.id, true, text.trim() || undefined))}>Zone en ordre, clore</button>
        </div>
      </div>
    </Modal>
  );
}

/** Rappel des travaux qui se gênent, avant de signer. */
export function ConflictNotice({ p }: { p: PermitDetail }) {
  const clash = p.conflicts.filter((c) => c.incompatible);
  if (!p.conflicts.length) return null;
  return (
    <div className={`notice ${clash.length ? "bad" : ""}`}>
      <strong>{clash.length ? "Travaux incompatibles au même moment sur ce site" : "Autres travaux au même moment sur ce site"}</strong>
      <ul>{p.conflicts.map((c) => <li key={c.id}><Link to={`/permits/${c.id}`}>{c.reference}</Link> {PERMIT_TYPES[c.type].label.toLowerCase()} : {c.title} · {c.place} · {c.incompatible ? spanOf(c) : `jusqu'à ${hourOf(c.endAt)}`}</li>)}</ul>
    </div>
  );
}
