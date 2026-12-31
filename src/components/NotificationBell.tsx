import { useCallback, useEffect, useRef, useState } from "react";
import { useLive } from "../lib/live";
import { useNavigate } from "react-router-dom";
import { type AppNotification, notificationsApi } from "../lib/actions";

const ago = (s: string) => {
  const min = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `il y a ${h} h` : new Date(s).toLocaleDateString("fr-FR");
};

/** Cloche de notifications (en direct ; toutes les 30 s si la liaison est coupée). */
export function NotificationBell() {
  const [data, setData] = useState<{ items: AppNotification[]; unread: number }>({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const load = useCallback(() => { notificationsApi.list().then(setData).catch(() => undefined); }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);
  useLive(["notifications"], load);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const go = async (n: AppNotification) => {
    setOpen(false);
    if (!n.read) await notificationsApi.read(n.id).catch(() => undefined);
    load();
    if (n.kind.startsWith("emergency_")) navigate(n.targetId ? `/emergencies/${n.targetId}` : "/emergencies");
    else if (n.kind === "weather_permit") navigate(n.targetId ? `/permits/${n.targetId}` : "/permits");
    else if (n.kind === "weather_alert") navigate(n.targetId ? `/weather/${n.targetId}` : "/weather");
    else if (n.kind === "weather_test") navigate("/weather");
    else if (n.incidentId) navigate(`/incidents/${n.incidentId}`);
    else if (n.actionId) navigate("/actions");
    else if (n.kind.startsWith("inspection_")) navigate("/inspections");
    else if (n.kind === "handover_posted") navigate("/handovers");
    else if (n.kind === "monthly_report") navigate("/monthly");
    else if (n.kind.startsWith("permit_")) navigate(n.targetId ? `/permits/${n.targetId}` : "/permits");
    else if (n.kind.startsWith("ppe_")) navigate(n.kind === "ppe_low_stock" ? "/ppe" : n.kind === "ppe_check_due" ? "/ppe?tab=units" : "/ppe?tab=issues");
    else if (n.kind === "account_requested") navigate("/users");
  };

  return (
    <div className="bell" ref={ref}>
      <button className="bell-btn" aria-label={`Notifications (${data.unread} non lues)`} onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {data.unread > 0 && <span className="bell-count">{data.unread > 9 ? "9+" : data.unread}</span>}
      </button>
      {open && (
        <div className="bell-menu">
          <div className="bell-head">
            <strong>Notifications</strong>
            {data.unread > 0 && <button className="link" onClick={() => notificationsApi.readAll().then(load)}>Tout marquer comme lu</button>}
          </div>
          {data.items.length === 0 ? <p className="muted small bell-empty">Aucune notification.</p> : (
            <ul>
              {data.items.map((n) => (
                <li key={n.id} className={`${n.read ? "" : "unread"} k-${n.kind}`} onClick={() => go(n)}>
                  <div className="bell-title">{n.title}</div>
                  {n.body && <div className="muted small">{n.body}</div>}
                  <div className="muted small">{ago(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
