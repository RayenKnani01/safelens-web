const BASE = "/api";
const TOKEN_KEY = "safelens.token";

export type Role = "inspector" | "supervisor" | "hse_manager" | "admin" | "viewer";

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  siteId: string | null;
  siteIds: string[];
  language: string;
  isActive: boolean;
}

export const ROLE_LABELS: Record<Role, string> = {
  inspector: "Inspecteur",
  supervisor: "Superviseur",
  hse_manager: "Responsable HSE",
  admin: "Administrateur",
  viewer: "Direction",
};

/** Rôles autorisés sur le back-office web (les inspecteurs utilisent le mobile). */
export const WEB_ROLES: Role[] = ["supervisor", "hse_manager", "admin", "viewer"];

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (t: string) => {
    try { localStorage.setItem(TOKEN_KEY, t); } catch { /* stockage indisponible */ }
  },
  clear: () => {
    try { localStorage.removeItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
  },
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez que l'API est démarrée.");
  }
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) {
    let detail = `Erreur ${res.status}`;
    try {
      // NestJS : { statusCode, message, error } — message peut être une liste (validation)
      const body = await res.json();
      if (typeof body.message === "string") detail = body.message;
      else if (Array.isArray(body.message)) detail = body.message.join(", ");
    } catch { /* corps non JSON */ }
    throw new ApiError(res.status, detail);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Télécharge un fichier protégé (photo, audio) et renvoie une URL locale (blob:). */
export async function apiBlobUrl(path: string): Promise<string> {
  const token = tokenStore.get();
  const res = await fetch(`${BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, `Fichier indisponible (${res.status})`);
  return URL.createObjectURL(await res.blob());
}

export const authApi = {
  login: (email: string, password: string) =>
    api<{ accessToken: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => api<User>("/auth/me"),
};

export const usersApi = {
  list: () => api<User[]>("/users"),
  create: (body: { fullName: string; email: string; password: string; role: Role; siteIds?: string[] }) =>
    api<User>("/users", { method: "POST", body: JSON.stringify(body) }),
  update: (id: string, body: Partial<Pick<User, "role" | "isActive" | "siteIds">>) =>
    api<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
};

export interface AppSettings { maxSitesPerUser: number }

export const settingsApi = {
  get: () => api<AppSettings>("/settings"),
  update: (body: Partial<AppSettings>) => api<AppSettings>("/settings", { method: "PATCH", body: JSON.stringify(body) }),
};
