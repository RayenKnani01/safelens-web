import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { type AskResult, assistantApi } from "../lib/extensions";

type Turn = { q: string; r?: AskResult; error?: string };
const EXAMPLES = [
  "Quels incidents de fuite à Ashtart ces derniers mois ?",
  "Quels sont les écarts EPI les plus fréquents ?",
  "Quel site a le plus d'incidents critiques ?",
];

export function AssistantPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const ask = async (question: string) => {
    if (question.trim().length < 3 || busy) return;
    setQ("");
    setBusy(true);
    const n = turns.length;
    setTurns((t) => [...t, { q: question }]);
    try {
      const r = await assistantApi.ask(question);
      setTurns((t) => t.map((x, i) => (i === n ? { ...x, r } : x)));
    } catch (e) {
      setTurns((t) => t.map((x, i) => (i === n ? { ...x, error: (e as Error).message } : x)));
    } finally {
      setBusy(false);
      setTimeout(() => end.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Assistant HSE</h1>
          <p className="muted">Questions en langage naturel sur l'historique des incidents. Les réponses citent leurs sources.</p>
        </div>
      </div>
      <div className="card chat">
        {turns.length === 0 && (
          <div className="examples">
            {EXAMPLES.map((e) => <button key={e} className="btn ghost" onClick={() => ask(e)}>{e}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i}>
            <div className="bubble me">{t.q}</div>
            <div className="bubble bot">
              {t.error ? <span className="late">{t.error}</span> : !t.r ? <span className="muted">Recherche dans les incidents…</span> : <>
                <p style={{ whiteSpace: "pre-wrap" }}>{t.r.answer}</p>
                {t.r.sources.length > 0 && (
                  <div className="sources">Sources : {t.r.sources.map((s) => (
                    <Link key={s.id} className="chip" to={`/incidents/${s.id}`} title={s.title}>{s.reference}</Link>
                  ))}</div>
                )}
              </>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="card row-inline" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input style={{ flex: 1 }} placeholder="Posez une question…" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" disabled={busy || q.trim().length < 3}>Envoyer</button>
      </form>
    </div>
  );
}
