import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useLive } from "../lib/live";
import { Link, useParams } from "react-router-dom";
import { Avatar } from "../components/Avatar";
import { SeverityBadge } from "../components/Badges";
import { SiteEmergencyDialog } from "../components/EmergencyDialogs";
import { ConfirmButton } from "../components/Modal";
import { CloseSiteDialog, SiteFormDialog } from "../components/SiteDialogs";
import { PlanEditor, PlanUpload, PlanView } from "../components/SitePlan";
import { ScoreCard } from "../components/SiteScore";
import { ZonesCard } from "../components/SiteZones";
import { useToast } from "../components/Toast";
import { LevelPill } from "../components/Weather";
import { formatDay } from "../lib/actions";
import { ROLE_LABELS } from "../lib/api";
import { PERMIT_STATUS, spanOf, type Permit } from "../lib/permits";
import { ppeApi, type PpeItem } from "../lib/ppe";
import { SITE_KIND_LABELS, sitesApi, whereOf, type Person, type SiteDetail, type SiteOverview } from "../lib/sites";

function Figure({ label, value, sub, tone, to }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; to: string }) {
  return <Link to={to} className={`card kpi tone-${tone ?? "petrol"}`}><span className="muted">{label}</span><strong>{value}</strong>{sub && <span className="small muted">{sub}</span>}</Link>;
}
function List({ title, to, empty, children }: { title: string; to: string; empty: string; children: ReactNode[] }) {
  return (
    <section className="card">
      <div className="card-head"><h2>{title}</h2>{children.length > 0 && <Link to={to} className="small">Tout voir</Link>}</div>
      {children.length ? <ul className="site-list">{children}</ul> : <p className="muted">{empty}</p>}
    </section>
  );
}
const People = ({ list }: { list: Person[] }) => <ul className="site-people">{list.map((p) => <li key={p.id}><Avatar name={p.fullName} photo={p.photo} size={34} /><span><strong>{p.fullName}</strong><br /><span className="muted small">{ROLE_LABELS[p.role]}</span></span></li>)}</ul>;

export function SitePage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const [o, setO] = useState<SiteOverview | null>(null);
  const [items, setItems] = useState<PpeItem[]>([]);
  const [dialog, setDialog] = useState<"edit" | "close" | "emergency" | null>(null);
  const [laying, setLaying] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => sitesApi.overview(id).then((d) => { setO(d); setError(""); }).catch((e) => setError(e.message)), [id]);
  useEffect(() => { setO(null); setLaying(false); void load(); ppeApi.catalog().then(setItems).catch(() => undefined); }, [load]);
  useLive(["sites"], load);

  if (!o) return <div className="page"><Link to="/sites" className="back">← Sites</Link>{error ? <div className="alert" role="alert">{error}</div> : <p className="muted">Chargement…</p>}</div>;
  const s = o.site, w = o.weather;
  /** Une fiche changée : les chiffres, eux, se relisent. */
  const changed = (site: SiteDetail) => { setO({ ...o, site }); void load(); };
  const act = async (fn: () => Promise<SiteDetail>, done: string) => { setError(""); try { changed(await fn()); toast(done, s.name); } catch (e) { setError((e as Error).message); } };
  const score = o.score?.current;

  return (
    <div className="page">
      <Link to="/sites" className="back">← Sites</Link>
      <div className="detail-head">
        <div>
          <h1>{s.name}</h1>
          <div className="chips">
            {[SITE_KIND_LABELS[s.kind], s.code, s.location, s.operator].filter(Boolean).map((t) => <span className="chip" key={t}>{t}</span>)}
            {!s.active && <span className="pill p-late">Fermé</span>}
          </div>
        </div>
        {s.can.manage && (
          <div className="actions">
            {s.active ? <><button className="btn outline" onClick={() => setDialog("edit")}>Modifier</button><button className="btn outline" onClick={() => setDialog("close")}>Fermer le site</button></>
              : <ConfirmButton label="Rouvrir le site" onConfirm={() => act(() => sitesApi.reopen(s.id), "Site rouvert")} />}
          </div>
        )}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {o.emergencyId && <Link to={`/emergencies/${o.emergencyId}`} className="notice bad"><strong>Une alerte est en cours sur ce site.</strong> Ouvrir l'appel</Link>}
      {!s.active && <div className="notice">Fermé le {formatDay(s.closedAt!)}{s.closedReason && ` : ${s.closedReason}`}. Ce qui suit est son historique et ce qui reste à finir.</div>}
      {s.active && s.approximate && s.can.manage && <div className="notice row-inline"><span>Position approximative : la météo et le « site le plus proche » peuvent se tromper.</span><button className="btn outline small" onClick={() => setDialog("edit")}>Le placer sur la carte</button></div>}

      <div className="kpis">
        <Figure label="Incidents ouverts" value={o.incidents.open} to={`/incidents?siteId=${s.id}`} tone={o.incidents.critical ? "red" : "orange"} sub={o.incidents.critical ? `dont ${o.incidents.critical} critique${o.incidents.critical > 1 ? "s" : ""}` : `${o.incidents.month} signalé${o.incidents.month > 1 ? "s" : ""} ce mois-ci`} />
        {o.actions && <Figure label="Actions en retard" value={o.actions.late} to="/actions" tone={o.actions.late ? "red" : "teal"} sub={`${o.actions.open} à faire`} />}
        <Figure label="Permis en cours" value={o.permits.active} to="/permits" sub={[o.permits.waiting && `${o.permits.waiting} à signer`, o.permits.overdue && `${o.permits.overdue} zone${o.permits.overdue > 1 ? "s" : ""} pas rendue${o.permits.overdue > 1 ? "s" : ""}`].filter(Boolean).join(" · ") || "aucun à signer"} tone={o.permits.overdue ? "red" : undefined} />
        {w?.now && <Figure label="Météo maintenant" value={`${Math.round(w.now.temp)} °C`} to={`/weather/${s.id}`} sub={w.today ? <span className="row-inline tight">Aujourd'hui <LevelPill level={w.today.level} /></span> : undefined} />}
        {o.ppe && <Figure label="EPI à commander" value={o.ppe.low.length} to="/ppe" tone={o.ppe.low.length ? "orange" : "teal"} sub={o.ppe.low.length ? o.ppe.low.slice(0, 2).map((l) => `${items.find((i) => i.key === l.item)?.label ?? l.item}${l.size ? ` ${l.size}` : ""}`).join(", ") : o.ppe.lines ? "stock suffisant" : "aucun stock enregistré"} />}
      </div>

      <div className="site-grid">
        <div className="stack">
          <List title="Incidents ouverts" to={`/incidents?siteId=${s.id}`} empty="Aucun incident ouvert.">
            {o.incidents.items.map((i) => <li key={i.id}><Link to={`/incidents/${i.id}`}><strong>{i.title || i.reference}</strong><span className="muted small">{[i.reference, whereOf(i)].filter(Boolean).join(" · ")}</span></Link><SeverityBadge severity={i.severity} /></li>)}
          </List>
          {o.actions && (
            <List title="Actions à faire" to="/actions" empty="Aucune action corrective à faire.">
              {o.actions.items.map((a) => <li key={a.id}><Link to={`/incidents/${a.incidentId}`}><strong>{a.title}</strong><span className="muted small">{[a.assignee, a.reference].filter(Boolean).join(" · ")}</span></Link><span className={`small nowrap ${a.late ? "late" : "muted"}`}>{a.late ? "En retard, " : ""}{formatDay(a.dueDate)}</span></li>)}
            </List>
          )}
          <List title="Permis de travail" to="/permits" empty="Aucun permis en cours.">
            {o.permits.items.map((p) => <li key={p.id}><Link to={`/permits/${p.id}`}><strong>{p.title}</strong><span className="muted small">{[whereOf(p), spanOf(p as unknown as Permit)].filter(Boolean).join(" · ")}</span></Link><span className={`pill ${p.overdue ? "p-late" : PERMIT_STATUS[p.status][1]}`}>{p.overdue ? "Zone à rendre" : PERMIT_STATUS[p.status][0]}</span></li>)}
          </List>
          <List title="Inspections à faire" to="/inspections" empty="Aucune inspection planifiée.">
            {o.inspections.items.map((i) => <li key={i.id}><span><strong>{i.title}</strong><span className="muted small">{i.assignee}</span></span><span className={`small nowrap ${i.late ? "late" : "muted"}`}>{i.late ? "En retard, " : ""}{formatDay(i.dueDate)}</span></li>)}
          </List>
        </div>
        <div className="stack">
          {o.score && score && <ScoreCard s={o.score} />}
          <section className="card stack">
            <h2>Responsables</h2>
            {o.people.inCharge.length ? <People list={o.people.inCharge} /> : <p className="late small">Aucun superviseur ni responsable HSE affecté à ce site.</p>}
            {o.people.team.length > 0 && <details><summary>{o.people.team.length} inspecteur{o.people.team.length > 1 && "s"}</summary><People list={o.people.team} /></details>}
          </section>
          <section className="card">
            <div className="card-head"><h2>En cas d'urgence</h2>{s.can.edit && <button className="btn outline small" onClick={() => setDialog("emergency")}>Modifier</button>}</div>
            <dl className="facts">
              <dt>Rassemblement</dt><dd>{s.assemblyPoint || <span className="late">À renseigner</span>}</dd>
              <dt>Poste d'urgence</dt><dd>{s.emergencyPhone ? <a href={`tel:${s.emergencyPhone.replace(/[^\d+]/g, "")}`}>{s.emergencyPhone}</a> : <span className="late">À renseigner</span>}</dd>
            </dl>
          </section>
        </div>
      </div>

      <ZonesCard o={o} onChange={changed} />

      <section className="card stack">
        <div className="card-head">
          <h2>Plan du site</h2>
          {s.plan && s.can.edit && !laying && <div className="row-inline tight">
            <button className="btn primary small" onClick={() => setLaying(true)}>Placer les zones et les secours</button>
            <PlanUpload site={s} label="Changer l'image" className="btn outline small" onDone={(d) => { changed(d); toast("Plan changé", d.markers.length || d.zones.some((z) => z.x !== null) ? "Vérifiez la place des repères" : d.name); }} />
            <ConfirmButton label="Supprimer" className="btn ghost small" confirm="Supprimer le plan ?" onConfirm={() => act(() => sitesApi.removePlan(s.id), "Plan supprimé")} />
          </div>}
        </div>
        {!s.plan ? (
          <div className="empty">
            <p>Aucun plan. Une vue aérienne ou un plan de masse suffit : il s'affiche sur les téléphones, aussi pendant une urgence.</p>
            {s.can.edit && <PlanUpload site={s} label="Ajouter un plan" onDone={(d) => { changed(d); setLaying(true); toast("Plan ajouté", "Placez maintenant les zones et les secours"); }} />}
          </div>
        ) : laying ? <PlanEditor key={s.plan.url} site={s} onClose={() => setLaying(false)} onSaved={(d) => { changed(d); setLaying(false); }} /> : <PlanView site={s} />}
      </section>

      {dialog === "edit" && <SiteFormDialog site={s} onClose={() => setDialog(null)} onDone={(d) => { setDialog(null); changed(d); toast("Site modifié", d.name); }} />}
      {dialog === "close" && <CloseSiteDialog site={s} onClose={() => setDialog(null)} onDone={(d) => { setDialog(null); changed(d); toast("Site fermé", d.name); }} />}
      {dialog === "emergency" && <SiteEmergencyDialog site={{ siteId: s.id, siteName: s.name, assemblyPoint: s.assemblyPoint, emergencyPhone: s.emergencyPhone, people: [] }} onClose={() => setDialog(null)} onDone={() => { setDialog(null); toast("Consignes enregistrées", s.name); void load(); }} />}
    </div>
  );
}
