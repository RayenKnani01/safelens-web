import { useEffect, useRef, useState } from "react";
import { authApi, tokenStore } from "./api";

/** Ce que le serveur annonce comme changé ; le contenu se relit par l'API. */
export type Topic = "incidents" | "actions" | "inspections" | "permits" | "ppe" | "handovers" | "sites" | "users" | "emergencies" | "notifications" | "settings" | "weather" | "me";

/** Attente entre deux essais de connexion, en secondes. */
const RETRY = [1, 2, 5, 10, 30];
/** Session fermée ou expirée. */
const DENIED = 4401;

const listeners = new Set<{ topics: readonly Topic[]; tell: () => void }>();
const watchers = new Set<(on: boolean) => void>();
let socket: WebSocket | null = null;
let wanted = false;
let online = false;
let seen = false;
let tries = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const setOnline = (on: boolean) => { online = on; watchers.forEach((w) => w(on)); };
const tell = (topics: readonly Topic[] | null) => listeners.forEach((l) => { if (!topics || l.topics.some((t) => topics.includes(t))) l.tell(); });

function connect() {
  clearTimeout(timer);
  const token = tokenStore.get();
  if (!wanted || socket || !token) return;
  const ws = (socket = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/live`));
  ws.onopen = () => ws.send(JSON.stringify({ token }));
  ws.onmessage = (m) => {
    const d = JSON.parse(String(m.data)) as { ready?: boolean; changed?: Topic[] };
    if (d.ready) {
      tries = 0;
      setOnline(true);
      if (seen) tell(null); // des changements ont pu passer pendant la coupure
      seen = true;
    }
    if (d.changed) tell(d.changed);
  };
  ws.onclose = (e) => {
    if (socket !== ws) return;
    socket = null;
    setOnline(false);
    if (!wanted) return;
    if (e.code === DENIED) void authApi.me().catch(() => undefined); // session fermée : l'écran de connexion revient
    timer = setTimeout(connect, RETRY[Math.min(tries++, RETRY.length - 1)] * 1000);
  };
}
/** Réseau revenu, onglet rouvert : pas besoin d'attendre le prochain essai. */
const now = () => { if (wanted && !socket && document.visibilityState === "visible") { tries = 0; connect(); } };
window.addEventListener("online", now);
document.addEventListener("visibilitychange", now);

export const live = {
  start() { wanted = true; connect(); },
  stop() {
    wanted = seen = false;
    clearTimeout(timer);
    const ws = socket;
    socket = null;
    ws?.close();
    setOnline(false);
  },
};

/** Relance [fn] quand un de ces sujets a changé. Plusieurs annonces rapprochées ne font qu'une relecture. */
export function useLive(topics: readonly Topic[], fn: () => void) {
  const latest = useRef(fn);
  latest.current = fn;
  const key = topics.join();
  useEffect(() => {
    let wait: ReturnType<typeof setTimeout> | undefined;
    const l = { topics: key.split(",") as Topic[], tell: () => { clearTimeout(wait); wait = setTimeout(() => latest.current(), 150); } };
    listeners.add(l);
    return () => { clearTimeout(wait); listeners.delete(l); };
  }, [key]);
}

export function useOnline() {
  const [on, setOn] = useState(online);
  useEffect(() => { setOn(online); watchers.add(setOn); return () => { watchers.delete(setOn); }; }, []);
  return on;
}
