import { useEffect, useState } from "react";
import { apiBlobUrl } from "../lib/api";

/** Photos déjà reçues. L'adresse change avec la photo : rien à invalider. */
const seen = new Map<string, Promise<string>>();
const load = (path: string) => {
  let p = seen.get(path);
  if (!p) {
    p = apiBlobUrl(path);
    p.catch(() => seen.delete(path)); // serveur coupé : on réessaiera
    seen.set(path, p);
  }
  return p;
};

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();

/** Photo de profil, ou les initiales. Décorative : le nom est toujours écrit à côté. */
export function Avatar({ name, photo, size = 36 }: { name: string; photo?: string | null; size?: number }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let on = true;
    setSrc("");
    if (photo) load(photo).then((u) => { if (on) setSrc(u); }).catch(() => undefined);
    return () => { on = false; };
  }, [photo]);
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  );
}
