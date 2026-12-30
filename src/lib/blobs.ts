import { apiBlobUrl } from "./api";

/** Images protégées déjà reçues. L'adresse change avec l'image : rien à invalider. */
const seen = new Map<string, Promise<string>>();
export const imageUrl = (path: string) => {
  let p = seen.get(path);
  if (!p) {
    p = apiBlobUrl(path);
    p.catch(() => seen.delete(path)); // serveur coupé : on réessaiera
    seen.set(path, p);
  }
  return p;
};
