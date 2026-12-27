import { useEffect, useState } from "react";
import { apiBlobUrl } from "../lib/api";
import { incidentsApi, type MediaItem } from "../lib/incidents";

const LANG: Record<string, string> = { fr: "français", ar: "arabe", en: "anglais" };

/** Charge un fichier protégé et libère l'URL locale au démontage. */
export function useBlobUrl(path: string) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let created: string | null = null;
    apiBlobUrl(path)
      .then((u) => { created = u; if (alive) setUrl(u); else URL.revokeObjectURL(u); })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; if (created) URL.revokeObjectURL(created); };
  }, [path]);
  return { url, failed };
}

function Photo({ item, onOpen }: { item: MediaItem; onOpen: (url: string) => void }) {
  const { url, failed } = useBlobUrl(item.url);
  if (failed) return <div className="photo placeholder">Image indisponible</div>;
  if (!url) return <div className="photo placeholder shimmer" aria-label="Chargement de la photo" />;
  return (
    <button className="photo" onClick={() => onOpen(url)} aria-label="Agrandir la photo">
      <img src={url} alt="Photo de l'incident" />
    </button>
  );
}

function VoiceNote({ incidentId, item, onRefresh }: { incidentId: string; item: MediaItem; onRefresh: () => void }) {
  const { url } = useBlobUrl(item.url);
  const [busy, setBusy] = useState(false);
  const t = item.transcript;

  // Tant que la transcription tourne, on relit l'incident toutes les 3 s.
  useEffect(() => {
    if (t.status !== "pending") return;
    const id = setInterval(onRefresh, 3000);
    return () => clearInterval(id);
  }, [t.status, onRefresh]);

  const retry = async () => {
    setBusy(true);
    try { await incidentsApi.retranscribe(incidentId, item.id); onRefresh(); } finally { setBusy(false); }
  };

  return (
    <div className="voice">
      <div className="voice-head">
        <span className="voice-icon" aria-hidden>🎙</span>
        <strong>Note vocale</strong>
        {t.status === "done" && t.language && <span className="muted small">· {LANG[t.language] ?? t.language}</span>}
      </div>
      {url ? <audio controls src={url} preload="metadata" /> : <div className="muted small">Chargement de l'audio…</div>}
      <div className="transcript">
        {t.status === "done" && (t.text ? <p>« {t.text} »</p> : <p className="muted">Rien de compréhensible dans l'enregistrement.</p>)}
        {t.status === "pending" && <p className="muted">Transcription en cours…</p>}
        {(t.status === "failed" || t.status === "unavailable") && (
          <p className="muted">
            {t.status === "failed" ? "La transcription a échoué." : "Service de transcription non démarré."}{" "}
            <button className="link" onClick={retry} disabled={busy}>{busy ? "Relance…" : "Relancer"}</button>
          </p>
        )}
      </div>
    </div>
  );
}

export function MediaGallery({ incidentId, media, onRefresh }: { incidentId: string; media: MediaItem[]; onRefresh: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const photos = media.filter((m) => m.kind === "photo");
  const audios = media.filter((m) => m.kind === "audio");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!media.length) return <p className="muted">Aucune photo ni note vocale.</p>;
  return (
    <>
      {photos.length > 0 && (
        <div className="photos">{photos.map((p) => <Photo key={p.id} item={p} onOpen={setOpen} />)}</div>
      )}
      {audios.map((a) => <VoiceNote key={a.id} incidentId={incidentId} item={a} onRefresh={onRefresh} />)}
      {open && (
        <div className="lightbox" role="dialog" aria-label="Photo agrandie" onClick={() => setOpen(null)}>
          <img src={open} alt="Photo de l'incident, agrandie" />
          <button className="lightbox-close" aria-label="Fermer">×</button>
        </div>
      )}
    </>
  );
}
