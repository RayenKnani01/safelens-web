import { useCallback, useEffect, useState } from "react";
import { useLive } from "../lib/live";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { TextDialog } from "../components/FormDialogs";
import { CheckDialog, GiveDialog, ReceiveDialog, ReturnDialog, StockDialog, UnitDialog } from "../components/PpeDialogs";
import { useToast } from "../components/Toast";
import { dayOf, manages, ppeApi, REASONS, UNIT_STATES, type IssueLine, type Missing, type Overview, type PpeItem, type StockLine, type UnitLine } from "../lib/ppe";
import { sitesApi, type Site } from "../lib/sites";
import { downloadFile } from "../lib/stats";

type Tab = "stock" | "issues" | "units";
type Dialog =
  | { kind: "receive"; line?: StockLine } | { kind: "give"; request?: IssueLine; unit?: UnitLine } | { kind: "stock"; line: StockLine }
  | { kind: "refuse" | "return"; issue: IssueLine } | { kind: "unit" } | { kind: "check"; unit: UnitLine } | null;

export function PpePage() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (["issues", "units"].includes(params.get("tab") ?? "") ? params.get("tab") : "stock") as Tab;
  const [items, setItems] = useState<PpeItem[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => { ppeApi.overview(siteId).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)); }, [siteId]);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  useLive(["ppe"], load);
  useEffect(() => { ppeApi.catalog().then(setItems).catch(() => undefined); sitesApi.list().then(setSites).catch(() => undefined); }, []);

  const mine = sites.filter((s) => manages(user, s.id));
  const canManage = mine.length > 0;
  const home = siteId || (mine.length === 1 ? mine[0].id : "");
  const label = (key: string) => items.find((i) => i.key === key)?.label ?? key;
  const name = (x: { item: string; size?: string; serial?: string }) => [label(x.item), x.size && `taille ${x.size}`, x.serial && `n° ${x.serial}`].filter(Boolean).join(", ");
  const done = (text: string) => () => { setDialog(null); load(); toast(text); };
  const close = () => setDialog(null);
  const go = (t: Tab) => setParams(t === "stock" ? {} : { tab: t }, { replace: true });

  const requests = data?.issues.filter((i) => i.status === "requested") ?? [];
  const held = data?.issues.filter((i) => i.status !== "requested") ?? [];
  const order = data?.stock.filter((s) => s.toOrder > 0) ?? [];
  const late = data?.units.filter((u) => u.state === "overdue") ?? [];
  const tiles: [string, number, string, Tab][] = [
    ["Demandes à traiter", requests.length, "#1B6A7D", "issues"], ["Articles à commander", order.length, "#c2410c", "stock"], ["Équipements à contrôler", late.length, "#e11d48", "units"],
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Équipements de protection</h1><p className="muted">Ce qu'il reste sur chaque site, qui a reçu quoi, et ce qui doit être contrôlé.</p></div>
        {canManage && <button className="btn primary" onClick={() => setDialog({ kind: "give" })}>Remettre un EPI</button>}
      </div>
      {data && (
        <div className="kpis ppe-kpis">
          {tiles.map(([text, n, tone, t]) => (
            <button key={text} className="card kpi" style={{ ["--tone" as string]: n ? tone : "var(--muted)" }} onClick={() => go(t)}><span className="muted small">{text}</span><strong>{n}</strong></button>
          ))}
        </div>
      )}
      <div className="permit-foot">
        <div className="tabs">
          {([["stock", "Stock"], ["issues", "Demandes et remises"], ["units", "Équipements contrôlés"]] as [Tab, string][]).map(([t, text]) => <button key={t} className={`tab ${tab === t ? "active" : ""}`} onClick={() => go(t)}>{text}</button>)}
        </div>
        <select aria-label="Filtrer par site" value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">Tous les sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {!data ? !error && <p className="muted">Chargement…</p> : tab === "stock" ? (
        <>
          {data.missing.length > 0 && <MissingCard missing={data.missing} label={label} />}
          <div className="ppe-bar">
            {canManage && <button className="btn outline" onClick={() => setDialog({ kind: "receive" })}>Ajouter une livraison</button>}
            {order.length > 0 && user?.role !== "viewer" && <button className="btn outline" onClick={() => downloadFile(`/ppe/order.xlsx${siteId ? `?siteId=${siteId}` : ""}`, "epi-a-commander.xlsx").catch((e) => setError(e.message))}>Liste de commande (Excel)</button>}
          </div>
          {data.stock.length === 0 ? <div className="card empty">Aucun EPI enregistré.{canManage && " Ajoutez une première livraison."}</div> : (
            <div className="card table-wrap"><table>
              <thead><tr><th>EPI</th><th>Taille</th><th>Site</th><th>En stock</th><th>Remis par mois</th><th>Avant la rupture</th><th>À commander</th></tr></thead>
              <tbody>
                {data.stock.map((s, i) => (
                  <tr key={s.id} className="clickable" onClick={() => setDialog({ kind: "stock", line: s })}>
                    <td>{data.stock[i - 1]?.item === s.item ? <span className="sr-only">{label(s.item)}</span> : <strong>{label(s.item)}</strong>}</td>
                    <td>{s.size || "—"}</td><td>{s.siteName ?? "—"}</td>
                    <td><button className="link ppe-qty" aria-label={`Détail : ${name(s)}`} onClick={(e) => { e.stopPropagation(); setDialog({ kind: "stock", line: s }); }}>{s.quantity}</button>{s.low && <span className="pill p-late">Stock bas</span>}</td>
                    <td>{s.perMonth ? s.perMonth.toLocaleString("fr-FR") : "—"}</td><td className={s.daysLeft !== null && s.daysLeft < 30 ? "late" : ""}>{s.daysLeft === null ? "—" : `${s.daysLeft} j`}</td>
                    <td><strong>{s.toOrder || "—"}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </>
      ) : tab === "issues" ? (
        <>
          {requests.length > 0 && (
            <section>
              <h2 className="section-title">Demandes <span className="count">{requests.length}</span></h2>
              <div className="grid-cards">
                {requests.map((r) => {
                  const stock = data.stock.find((s) => s.item === r.item && s.size === r.size && s.siteId === r.siteId)?.quantity ?? 0;
                  const tracked = items.find((i) => i.key === r.item)?.tracked;
                  return (
                    <div key={r.id} className="card permit-card waiting">
                      <div><strong>{name(r)}{r.quantity > 1 && ` × ${r.quantity}`}</strong><div className="muted small">{r.holderName} · {r.siteName}</div></div>
                      <div className="small">{REASONS[r.reason]}{r.note && ` : « ${r.note} »`}</div>
                      {!tracked && <div className={`small ${stock < r.quantity ? "late" : "muted"}`}>{stock ? `${stock} en stock` : "Rien en stock"}</div>}
                      {manages(user, r.siteId) && <div className="permit-actions"><button className="btn primary" onClick={() => setDialog({ kind: "give", request: r })}>Remettre</button><button className="btn ghost" onClick={() => setDialog({ kind: "refuse", issue: r })}>Refuser</button></div>}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          <h2 className="section-title">EPI remis <span className="count">{held.length}</span></h2>
          {held.length === 0 ? <div className="card empty">Aucun EPI remis pour l'instant.</div> : (
            <div className="card table-wrap"><table>
              <thead><tr><th>Personne</th><th>EPI</th><th>Site</th><th>Remis le</th><th>À remplacer</th><th>Réception</th><th /></tr></thead>
              <tbody>
                {held.map((i) => (
                  <tr key={i.id}>
                    <td><strong>{i.holderName}</strong>{!i.holderId && <div className="muted small">Sans compte</div>}</td><td>{name(i)}{i.quantity > 1 && ` × ${i.quantity}`}</td><td>{i.siteName ?? "—"}</td>
                    <td className="small">{dayOf(i.givenAt)}<div className="muted small">par {i.givenBy?.fullName ?? "—"}</div></td><td className={i.due ? "late" : ""}>{dayOf(i.replaceAt)}</td>
                    <td>{i.status === "given" ? <span className="pill p-open">À confirmer</span> : <span className="pill p-verified">{i.holderId ? "Confirmée" : "En main propre"}</span>}</td>
                    <td>{manages(user, i.siteId) && <button className="btn ghost" onClick={() => setDialog({ kind: "return", issue: i })}>Retour</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </>
      ) : (
        <>
          {canManage && <div className="ppe-bar"><button className="btn outline" onClick={() => setDialog({ kind: "unit" })}>Ajouter un équipement</button></div>}
          {data.units.length === 0 ? <div className="card empty">Aucun harnais, détecteur ou appareil respiratoire enregistré.</div> : (
            <div className="card table-wrap"><table>
              <thead><tr><th>Équipement</th><th>N° de série</th><th>Site</th><th>État</th><th>Prochain contrôle</th><th>Chez</th><th /></tr></thead>
              <tbody>
                {data.units.map((u) => {
                  const [text, tone] = UNIT_STATES[u.state];
                  return (
                    <tr key={u.id}>
                      <td><strong>{label(u.item)}</strong></td><td>{u.serial}</td><td>{u.siteName ?? "—"}</td><td><span className={`pill ${tone}`}>{text}</span>{u.state === "out" && u.lastCheck && <div className="muted small">{u.lastCheck.comment}</div>}</td>
                      <td className={u.state === "overdue" ? "late" : ""}>{dayOf(u.nextCheckAt)}</td><td>{u.holderName ?? <span className="muted">Au magasin</span>}</td>
                      <td className="nowrap">{manages(user, u.siteId) && <><button className="btn ghost" onClick={() => setDialog({ kind: "check", unit: u })}>Contrôler</button>
                        {!u.holderName && ["ok", "due"].includes(u.state) && <button className="btn ghost" onClick={() => setDialog({ kind: "give", unit: u })}>Remettre</button>}</>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
          <p className="muted small">Un équipement dont le contrôle est dépassé ne peut pas être remis. Intervalles tirés de guides publics (HSE INDG367 et HSG53) : la notice du fabricant prime.</p>
        </>
      )}

      {dialog?.kind === "receive" && <ReceiveDialog items={items} sites={mine} siteId={home} line={dialog.line} onClose={close} onDone={done("Livraison ajoutée au stock")} />}
      {dialog?.kind === "give" && data && <GiveDialog items={items} sites={mine} siteId={home} data={data} request={dialog.request} unit={dialog.unit} onClose={close} onDone={done("EPI remis")} />}
      {dialog?.kind === "stock" && <StockDialog key={dialog.line.id} line={dialog.line} name={`${name(dialog.line)} · ${dialog.line.siteName ?? ""}`} canManage={manages(user, dialog.line.siteId)} onChange={load} onClose={close}
        onReceive={() => setDialog({ kind: "receive", line: dialog.line })} />}
      {dialog?.kind === "refuse" && <TextDialog title="Refuser la demande" action="Refuser" danger required label="Motif" hint={`${name(dialog.issue)}, pour ${dialog.issue.holderName}.`} onSend={(t) => ppeApi.refuse(dialog.issue.id, t)} onClose={close} onDone={done("Demande refusée")} />}
      {dialog?.kind === "return" && <ReturnDialog issue={dialog.issue} items={items} name={name(dialog.issue)} onClose={close} onDone={done("Retour enregistré")} />}
      {dialog?.kind === "unit" && <UnitDialog items={items} sites={mine} siteId={home} onClose={close} onDone={done("Équipement ajouté")} />}
      {dialog?.kind === "check" && <CheckDialog unit={dialog.unit} name={label(dialog.unit.item)} onClose={close} onDone={done("Contrôle enregistré")} />}
    </div>
  );
}

/** Signalements « EPI manquant » face au stock : faut-il commander, ou faire porter ce qui est là ? */
function MissingCard({ missing, label }: { missing: Missing[]; label: (key: string) => string }) {
  return (
    <section className="card stack ppe-missing">
      <h2>EPI manquants signalés sur le terrain, 30 derniers jours</h2>
      <ul>
        {missing.slice(0, 6).map((m) => (
          <li key={m.siteId + m.item}>
            <strong>{m.reports}</strong><span>{label(m.item)}<span className="muted small"> · {m.siteName}</span></span>
            <span className={`small ${m.inStock ? "muted" : "late"}`}>{m.inStock ? `${m.inStock} en stock : à faire porter` : "Rien en stock : à commander"}</span>
          </li>
        ))}
      </ul>
      <p className="muted small">D'après les photos analysées par l'IA et le texte des signalements.</p>
    </section>
  );
}
