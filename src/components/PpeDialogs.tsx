import { useEffect, useRef, useState, type FormEvent } from "react";
import { actionsApi, type Assignee } from "../lib/actions";
import { formatDate } from "../lib/incidents";
import { dayOf, MOVES, ppeApi, type IssueLine, type Overview, type PpeItem, type StockDetail, type StockLine, type UnitLine } from "../lib/ppe";
import type { Site } from "../lib/sites";
import { AssigneeOptions } from "./AssigneeOptions";
import { useSend } from "./FormDialogs";
import { Modal } from "./Modal";

type Close = { onClose: () => void; onDone: () => void };
const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s) : NaN);
const Problem = ({ text }: { text: string }) => (text ? <div className="alert" role="alert">{text}</div> : null);

function Buttons({ busy, disabled, action, onClose }: { busy: boolean; disabled?: boolean; action: string; onClose: () => void }) {
  return (
    <div className="row-end">
      <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
      <button className="btn primary" disabled={busy || disabled}>{busy ? "Envoi…" : action}</button>
    </div>
  );
}
const SiteSelect = ({ sites, value, onChange }: { sites: Site[]; value: string; onChange: (v: string) => void }) => (
  <label>Site<select value={value} onChange={(e) => onChange(e.target.value)}><option value="">Choisir…</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
);

/** Une livraison arrive : elle s'ajoute au stock. */
export function ReceiveDialog({ items, sites, siteId, line, onClose, onDone }: Close & { items: PpeItem[]; sites: Site[]; siteId: string; line?: StockLine | null }) {
  const [f, setF] = useState({ siteId: line?.siteId ?? siteId, item: line?.item ?? "", size: line?.size ?? "", quantity: line?.toOrder ? String(line.toOrder) : "", comment: "" });
  const { busy, error, send } = useSend(onDone);
  const item = items.find((i) => i.key === f.item);
  const ready = f.siteId && item && (!item.sizes.length || f.size) && whole(f.quantity) > 0;
  const submit = (e: FormEvent) => { e.preventDefault(); void send(async () => { await ppeApi.receive({ ...f, quantity: whole(f.quantity) }); }); };
  return (
    <Modal title="Ajouter une livraison" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <SiteSelect sites={sites} value={f.siteId} onChange={(v) => setF({ ...f, siteId: v })} />
        <div className="half-fields">
          <label>EPI<select value={f.item} onChange={(e) => setF({ ...f, item: e.target.value, size: "" })}><option value="">Choisir…</option>{items.filter((i) => !i.tracked).map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select></label>
          {!!item?.sizes.length && <label>Taille<select value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })}><option value="">Choisir…</option>{item.sizes.map((s) => <option key={s}>{s}</option>)}</select></label>}
          <label>Quantité reçue<input inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></label>
          <label>Bon de livraison (facultatif)<input value={f.comment} maxLength={200} onChange={(e) => setF({ ...f, comment: e.target.value })} /></label>
        </div>
        <Problem text={error} />
        <Buttons busy={busy} disabled={!ready} action="Ajouter au stock" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** Remettre un EPI : en réponse à une demande, ou directement à quelqu'un. */
export function GiveDialog({ items, sites, siteId, data, request, unit, onClose, onDone }: Close & {
  items: PpeItem[]; sites: Site[]; siteId: string; data: Overview; request?: IssueLine | null; unit?: UnitLine | null;
}) {
  const uuid = useRef(crypto.randomUUID?.());
  const [people, setPeople] = useState<Assignee[]>([]);
  const [f, setF] = useState({
    siteId: request?.siteId ?? unit?.siteId ?? siteId, item: request?.item ?? unit?.item ?? "", size: request?.size ?? "", quantity: String(request?.quantity ?? 1),
    unitId: unit?.id ?? "", holderId: "", holderName: "", replaceAt: "",
  });
  const [guest, setGuest] = useState(false);
  const { busy, error, send } = useSend(onDone);
  useEffect(() => { if (!request) actionsApi.assignees().then(setPeople).catch(() => undefined); }, [request]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const item = items.find((i) => i.key === f.item);
  const units = data.units.filter((u) => u.item === f.item && u.siteId === f.siteId && !u.holderName && u.state !== "out");
  const left = data.stock.filter((s) => s.item === f.item && s.siteId === f.siteId);
  const inSize = left.find((s) => s.size === (item?.sizes.length ? f.size : ""))?.quantity ?? 0;
  const who = request || (guest ? f.holderName.trim().length >= 3 : f.holderId);
  const ready = f.siteId && item && who && (item.tracked ? f.unitId : whole(f.quantity) > 0 && whole(f.quantity) <= inSize && (!item.sizes.length || f.size));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(async () => {
      await ppeApi.give({
        ...(request ? { requestId: request.id } : { siteId: f.siteId, item: f.item, ...(guest ? { holderName: f.holderName.trim() } : { holderId: f.holderId }) }),
        ...(item!.tracked ? { unitId: f.unitId } : { size: f.size || undefined, quantity: whole(f.quantity) }),
        replaceAt: f.replaceAt ? new Date(`${f.replaceAt}T12:00`).toISOString() : undefined, clientUuid: request ? undefined : uuid.current,
      });
    });
  };
  return (
    <Modal title={request ? `Remettre à ${request.holderName}` : "Remettre un EPI"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {request ? <p className="muted small">{item?.label}{request.note && ` · « ${request.note} »`} · {request.siteName}</p> : (
          <>
            <SiteSelect sites={sites} value={f.siteId} onChange={(v) => setF({ ...f, siteId: v, unitId: "" })} />
            <div className="choice" role="group" aria-label="À qui">
              <button type="button" className={guest ? "" : "on"} aria-pressed={!guest} onClick={() => setGuest(false)}>Personne avec un compte</button>
              <button type="button" className={guest ? "on" : ""} aria-pressed={guest} onClick={() => setGuest(true)}>Sans compte (sous-traitant)</button>
            </div>
            {guest
              ? <label>Nom et prénom<input value={f.holderName} onChange={set("holderName")} maxLength={80} /></label>
              : <label>Personne<select value={f.holderId} onChange={set("holderId")}><option value="">Choisir…</option><AssigneeOptions people={people} siteId={f.siteId} /></select></label>}
            <label>EPI<select value={f.item} onChange={(e) => setF({ ...f, item: e.target.value, size: "", unitId: "" })}><option value="">Choisir…</option>{items.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select></label>
          </>
        )}
        {item?.tracked && f.siteId && (units.length ? (
          <label>Numéro de série<select value={f.unitId} onChange={set("unitId")}><option value="">Choisir…</option>
            {units.map((u) => <option key={u.id} value={u.id} disabled={u.state === "overdue"}>{u.serial}{u.state === "overdue" ? " : à contrôler d'abord" : ` : contrôle avant le ${dayOf(u.nextCheckAt)}`}</option>)}</select></label>
        ) : <div className="notice">Aucun {item.label.toLowerCase()} disponible sur ce site.</div>)}
        {item && !item.tracked && (
          <div className="half-fields">
            {!!item.sizes.length && <label>Taille<select value={f.size} onChange={set("size")}><option value="">Choisir…</option>{item.sizes.map((s) => <option key={s} value={s}>{s} ({left.find((l) => l.size === s)?.quantity ?? 0} en stock)</option>)}</select></label>}
            <label>Quantité<input inputMode="numeric" value={f.quantity} onChange={set("quantity")} />{(!item.sizes.length || f.size) && f.siteId && <small className={whole(f.quantity) > inSize ? "late" : "muted"}>{inSize} en stock</small>}</label>
          </div>
        )}
        {item && <label>À remplacer avant le (facultatif)<input type="date" value={f.replaceAt} onChange={set("replaceAt")} min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} />
          <small className="muted">{item.renewMonths ? `Sans date : ${item.renewMonths / 12} ans après la remise.` : "Selon la notice du fabricant."}</small></label>}
        {item?.advice && <div className="notice">{item.advice}.</div>}
        <Problem text={error} />
        <Buttons busy={busy} disabled={!ready} action="Remettre" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function ReturnDialog({ issue, items, name, onClose, onDone }: Close & { issue: IssueLine; items: PpeItem[]; name: string }) {
  const reusable = items.find((i) => i.key === issue.item)?.reusable;
  const [state, setState] = useState<"good" | "worn" | "lost" | null>(null);
  const [text, setText] = useState("");
  const { busy, error, send } = useSend(onDone);
  const options = [...(reusable ? [["good", "Bon état"]] : []), ["worn", "Usé ou abîmé"], ["lost", "Perdu"]] as ["good" | "worn" | "lost", string][];
  return (
    <Modal title="Retour d'un EPI" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(async () => { await ppeApi.giveBack(issue.id, state!, text.trim()); }); }}>
        <p className="muted small">{name}, remis à {issue.holderName} le {dayOf(issue.givenAt)}.</p>
        <div className="choice" role="group" aria-label="État">{options.map(([k, label]) => <button key={k} type="button" className={state === k ? "on" : ""} aria-pressed={state === k} onClick={() => setState(k)}>{label}</button>)}</div>
        {state === "good" && <div className="notice good">Il retourne au stock.</div>}
        {state && <label>{state === "good" ? "Remarque (facultatif)" : "Que s'est-il passé ?"}<textarea rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>}
        <Problem text={error} />
        <Buttons busy={busy} disabled={!state || (state !== "good" && text.trim().length < 3)} action="Enregistrer" onClose={onClose} />
      </form>
    </Modal>
  );
}

/** Un article : seuil, inventaire et mouvements. */
export function StockDialog({ line, name, canManage, onChange, onClose, onReceive }: {
  line: StockLine; name: string; canManage: boolean; onChange: () => void; onClose: () => void; onReceive: () => void;
}) {
  const [d, setD] = useState<StockDetail | null>(null);
  const [min, setMin] = useState(String(line.min));
  const [counting, setCounting] = useState(false);
  const [count, setCount] = useState("");
  const [why, setWhy] = useState("");
  const load = () => { ppeApi.stock(line.id).then(setD).catch(() => undefined); };
  useEffect(load, [line.id]);
  const saved = () => { setCounting(false); setCount(""); setWhy(""); load(); onChange(); };
  const minSend = useSend<void>(saved), countSend = useSend<void>(saved);
  const cur = d ?? line;
  return (
    <Modal title={name} onClose={onClose}>
      <div className="stack">
        <div className="kpi-row">
          <div className="kpi"><strong>{cur.quantity}</strong><span>en stock</span></div>
          <div className="kpi"><strong>{cur.perMonth.toLocaleString("fr-FR")}</strong><span>remis par mois</span></div>
          <div className="kpi"><strong>{cur.daysLeft === null ? "—" : `${cur.daysLeft} j`}</strong><span>avant la rupture</span></div>
          <div className="kpi"><strong>{cur.toOrder || "—"}</strong><span>à commander</span></div>
        </div>
        {canManage && (
          <>
            <div className="ppe-tools">
              <button className="btn primary" onClick={onReceive}>Ajouter une livraison</button>
              <button className="btn outline" aria-expanded={counting} onClick={() => setCounting(!counting)}>Inventaire</button>
              <form onSubmit={(e) => { e.preventDefault(); void minSend.send(async () => { await ppeApi.setMin(line.id, whole(min)); }); }}>
                <label>Alerte à partir de<input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label>
                {whole(min) !== cur.min && <button className="btn outline" disabled={minSend.busy || Number.isNaN(whole(min))}>Enregistrer</button>}
              </form>
            </div>
            {counting && (
              <form className="ppe-count" onSubmit={(e) => { e.preventDefault(); void countSend.send(async () => { await ppeApi.count(line.id, whole(count), why.trim()); }); }}>
                <label>Quantité comptée<input autoFocus inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
                <label>Raison de l'écart<input value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} placeholder="Inventaire du mois" /></label>
                <button className="btn primary" disabled={countSend.busy || Number.isNaN(whole(count)) || why.trim().length < 3}>Corriger</button>
              </form>
            )}
            <Problem text={minSend.error || countSend.error} />
          </>
        )}
        <div className="table-wrap"><table>
          <thead><tr><th>Date</th><th>Mouvement</th><th>Qté</th><th>Reste</th><th>Par</th></tr></thead>
          <tbody>
            {(d?.history ?? []).map((h, i) => (
              <tr key={i}><td className="nowrap small">{formatDate(h.at)}</td><td>{MOVES[h.kind]}{h.who && ` · ${h.who}`}{h.comment && <div className="muted small">{h.comment}</div>}</td>
                <td><strong>{h.delta > 0 ? `+${h.delta}` : h.delta}</strong></td><td>{h.after}</td><td className="small">{h.by?.fullName ?? "—"}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </Modal>
  );
}

/** Enregistrer un harnais, un détecteur ou un appareil respiratoire. */
export function UnitDialog({ items, sites, siteId, onClose, onDone }: Close & { items: PpeItem[]; sites: Site[]; siteId: string }) {
  const [f, setF] = useState({ siteId, item: "", serial: "", lastCheckAt: "" });
  const { busy, error, send } = useSend(onDone);
  const item = items.find((i) => i.key === f.item);
  return (
    <Modal title="Ajouter un équipement" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(async () => { await ppeApi.addUnit({ ...f, lastCheckAt: f.lastCheckAt ? new Date(`${f.lastCheckAt}T00:00`).toISOString() : undefined }); }); }}>
        <SiteSelect sites={sites} value={f.siteId} onChange={(v) => setF({ ...f, siteId: v })} />
        <div className="half-fields">
          <label>Équipement<select value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })}><option value="">Choisir…</option>{items.filter((i) => i.tracked).map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select></label>
          <label>Numéro de série<input value={f.serial} maxLength={60} onChange={(e) => setF({ ...f, serial: e.target.value })} /></label>
          <label>Dernier contrôle<input type="date" value={f.lastCheckAt} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setF({ ...f, lastCheckAt: e.target.value })} />
            <small className="muted">Inconnu ? Laissez vide : il sera à contrôler avant d'être remis.</small></label>
        </div>
        {item?.checkMonths && <p className="muted small">Contrôle {item.checkMonths === 1 ? "chaque mois" : `tous les ${item.checkMonths} mois`}. La notice du fabricant prime.</p>}
        <Problem text={error} />
        <Buttons busy={busy} disabled={!f.siteId || !f.item || f.serial.trim().length < 2} action="Ajouter" onClose={onClose} />
      </form>
    </Modal>
  );
}

export function CheckDialog({ unit, name, onClose, onDone }: Close & { unit: UnitLine; name: string }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const { busy, error, send } = useSend(onDone);
  return (
    <Modal title={`Contrôler ${unit.serial}`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send(async () => { await ppeApi.check(unit.id, ok!, text.trim()); }); }}>
        <p className="muted small">{name}{unit.lastCheck && `, dernier contrôle le ${dayOf(unit.lastCheck.at)}`}. À faire par une personne compétente.</p>
        <div className="choice" role="group" aria-label="Résultat">
          <button type="button" className={ok === true ? "on" : ""} aria-pressed={ok === true} onClick={() => setOk(true)}>Bon pour le service</button>
          <button type="button" className={ok === false ? "on bad" : ""} aria-pressed={ok === false} onClick={() => setOk(false)}>Hors service</button>
        </div>
        {ok === false && unit.holderName && <div className="notice bad"><strong>{unit.holderName} porte cet équipement.</strong> S'il a un compte, il sera prévenu tout de suite de ne plus l'utiliser. Allez aussi le voir.</div>}
        {ok !== null && <label>{ok ? "Remarque (facultatif)" : "Quel défaut ?"}<textarea rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></label>}
        <Problem text={error} />
        <Buttons busy={busy} disabled={ok === null || (!ok && text.trim().length < 3)} action="Enregistrer le contrôle" onClose={onClose} />
      </form>
    </Modal>
  );
}
