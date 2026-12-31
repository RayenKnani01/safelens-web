import { useToast } from "../components/Toast";
import { useLive } from "../lib/live";
import { useEffect, useState } from "react";
import { apiBlobUrl } from "../lib/api";
import { type Handover, handoversApi } from "../lib/extensions";

const fmt = (s: string) => new Date(s).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

export function HandoversPage() {
  const [items, setItems] = useState<Handover[] | null>(null);
  const [error, setError] = useState("");
  const load = () => handoversApi.list().then(setItems).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000); // les notes en cours de traitement se mettent à jour
    return () => clearInterval(t);
  }, []);
  useLive(["handovers"], load);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Passations de poste</h1>
          <p className="muted">Notes vocales enregistrées sur mobile en fin de poste, transcrites et résumées par l'IA.</p>
        </div>
      </div>
      {error && <div className="alert">{error}</div>}
      {items === null ? <p className="muted">Chargement…</p> : items.length === 0 ? <div className="card"><p className="muted empty">Aucune passation.</p></div> : (
        <div className="stack">{items.map((h) => <HandoverCard key={h.id} h={h} onAck={(n) => setItems(items.map((x) => (x.id === n.id ? n : x)))} onError={setError} />)}</div>
      )}
    </div>
  );
}

function HandoverCard({ h, onAck, onError }: { h: Handover; onAck: (h: Handover) => void; onError: (m: string) => void }) {
  const toast = useToast();
  const [audio, setAudio] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const List = ({ title, items, cls }: { title: string; items: string[]; cls: string }) =>
    items.length ? <div className={`ho-col ${cls}`}><h4>{title}</h4><ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null;
  return (
    <div className="card handover">
      <div className="page-head">
        <div>
          <strong>{h.author?.fullName ?? "—"}</strong> <span className="muted">· {h.siteName ?? "sans site"} · {fmt(h.createdAt)}</span>
        </div>
        <div className="row-inline">
          {h.status === "processing" && <span className="pill p-open">Transcription…</span>}
          {h.status === "failed" && <span className="pill p-late" title={h.error}>Échec</span>}
          {h.acknowledged ? <span className="pill p-verified">Lu</span>
            : h.status === "ready" && <button className="btn primary" onClick={() => handoversApi.ack(h.id).then((n) => { onAck(n); toast("Passation lue", "Votre lecture est enregistrée."); }).catch((e) => onError(e.message))}>Accuser réception</button>}
        </div>
      </div>
      {h.summary && <p>{h.summary}</p>}
      <div className="ho-grid">
        <List title="En cours" items={h.inProgress} cls="ho-progress" />
        <List title="Risques" items={h.risks} cls="ho-risk" />
        <List title="À faire" items={h.toDo} cls="ho-todo" />
      </div>
      <div className="row-inline">
        {audio ? <audio controls src={audio} /> : <button className="btn ghost" onClick={() => apiBlobUrl(h.audioUrl).then(setAudio).catch((e) => onError(e.message))}>▶ Écouter</button>}
        {h.transcript && <button className="btn ghost" onClick={() => setShowText(!showText)}>{showText ? "Masquer" : "Transcription"}</button>}
        {h.acknowledgedBy.length > 0 && <span className="muted small">Lu par {h.acknowledgedBy.map((a) => a.user?.fullName).join(", ")}</span>}
      </div>
      {showText && <blockquote className="transcript">{h.transcript}</blockquote>}
    </div>
  );
}
