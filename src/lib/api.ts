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
  /** Application d'authentification activée. */
  totpEnabled?: boolean;
  /** Adresse de la photo de profil ; change avec la photo. */
  photo?: string | null;
}

export type AccountStatus = "active" | "pending" | "invited" | "rejected";

/** Compte vu par la personne qui le gère. */
export interface AdminUser extends User {
  status: AccountStatus;
  emailVerified: boolean;
  totpEnabled: boolean;
  requestNote: string;
  createdAt: string | null;
  lastLoginAt: string | null;
  /** Fin du blocage après trop d'essais. */
  lockedUntil: string | null;
  /** Ce que la personne connectée peut faire sur ce compte ; le serveur revérifie. */
  can: { edit: boolean; email: boolean; disable: boolean; remove: boolean; totp: boolean };
}

/** Rôles et sites que la personne connectée peut donner ; `sites` null = tous. */
export interface UserRights { roles: Role[]; sites: string[] | null; maxSitesPerUser: number; mail: AppSettings["mail"] }
/** Rôles qui gèrent des comptes, chacun en dessous du sien. */
export const ACCOUNT_MANAGERS: Role[] = ["supervisor", "hse_manager", "admin"];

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
  constructor(public status: number, message: string, public code = "") {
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

/** Preuve que ce navigateur a déjà reçu un code pour cette adresse : évite d'en redemander un. */
const deviceKey = (email: string) => `safelens.device.${email.trim().toLowerCase()}`;
export const deviceStore = {
  get: (email: string) => {
    try { return localStorage.getItem(deviceKey(email)) ?? undefined; } catch { return undefined; }
  },
  set: (email: string, t: string) => {
    try { localStorage.setItem(deviceKey(email), t); } catch { /* stockage indisponible */ }
  },
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = tokenStore.get();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  // Pour un fichier (FormData), le navigateur écrit lui-même le type et sa séparation.
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "Serveur injoignable. Vérifiez que l'API est démarrée.");
  }
  if (res.status === 401 && token) onUnauthorized();
  if (!res.ok) {
    let detail = `Erreur ${res.status}`;
    let code = "";
    try {
      // NestJS : { statusCode, message, error } — message peut être une liste (validation)
      const body = await res.json();
      if (typeof body.message === "string") detail = body.message;
      else if (Array.isArray(body.message)) detail = body.message.join(", ");
      if (typeof body.code === "string") code = body.code;
    } catch { /* corps non JSON */ }
    throw new ApiError(res.status, detail, code);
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

const send = <T>(path: string, method: string, body?: unknown) =>
  api<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/** Un code a été envoyé (ou se lit dans l'application d'authentification). */
export interface Challenge { challengeId: string; emailHint: string | null; expiresIn: number }
export interface LoginChallenge extends Challenge { otpRequired: true; method: "email" | "totp" }
export interface Tokens { accessToken: string; deviceToken?: string; otpRequired?: undefined }
export interface AuthOptions { signup: boolean; reset: boolean; domains: string[] }
export interface SessionInfo { id: string; deviceName: string; platform: string; ip: string; createdAt: string; lastSeenAt: string; current: boolean }

export const authApi = {
  options: () => api<AuthOptions>("/auth/options"),
  login: (email: string, password: string) =>
    send<Tokens | LoginChallenge>("/auth/login", "POST", { email, password, deviceToken: deviceStore.get(email), platform: "web" }),
  verifyLogin: (challengeId: string, code: string) => send<Tokens>("/auth/login/verify", "POST", { challengeId, code, platform: "web" }),
  resend: (challengeId: string) => send<{ expiresIn: number }>("/auth/codes/resend", "POST", { challengeId }),
  register: (body: { fullName: string; email: string; password: string; role: Role; note?: string; language: string }) =>
    send<Challenge>("/auth/register", "POST", body),
  verifyRegister: (challengeId: string, code: string) => send<{ status: string }>("/auth/register/verify", "POST", { challengeId, code }),
  forgot: (email: string) => send<Challenge>("/auth/password/forgot", "POST", { email }),
  reset: (challengeId: string, code: string, password: string) => send<void>("/auth/password/reset", "POST", { challengeId, code, password }),
  acceptInvite: (email: string, code: string, password: string) =>
    send<{ email: string; role: Role }>("/auth/invitation/accept", "POST", { email, code, password }),
  logout: () => send<void>("/auth/logout", "POST"),
  me: () => api<User>("/auth/me"),
  updateMe: (body: { fullName?: string; language?: string }) => send<User>("/auth/me", "PATCH", body),
  setPhoto: (photo: Blob) => {
    const body = new FormData();
    body.append("file", photo, "profil.jpg");
    return api<User>("/auth/me/photo", { method: "POST", body });
  },
  removePhoto: () => send<User>("/auth/me/photo", "DELETE"),
  changePassword: (currentPassword: string, newPassword: string) => send<void>("/auth/me/password", "POST", { currentPassword, newPassword }),
  changeEmail: (email: string, password: string) => send<Challenge>("/auth/me/email", "POST", { email, password }),
  verifyEmail: (challengeId: string, code: string) => send<User>("/auth/me/email/verify", "POST", { challengeId, code }),
  totpSetup: (password: string) => send<{ secret: string; otpauthUrl: string; qr: string }>("/auth/me/totp/setup", "POST", { password }),
  totpEnable: (code: string) => send<{ recoveryCodes: string[] }>("/auth/me/totp/enable", "POST", { code }),
  totpDisable: (password: string) => send<void>("/auth/me/totp/disable", "POST", { password }),
  sessions: () => api<SessionInfo[]>("/auth/me/sessions"),
  closeSession: (id: string) => send<void>(`/auth/me/sessions/${id}`, "DELETE"),
  closeOthers: () => send<void>("/auth/me/sessions", "DELETE"),
};

/** `code` n'est rendu que si l'e-mail ne peut pas partir : la personne qui invite le transmet elle-même. */
export interface InviteResult { user: AdminUser; sent: boolean; code: string | null }

/** Ce que laisse une personne dont on supprime le compte. */
export interface Departure {
  reports: number;
  actions: number;
  inspections: number;
  schedules: number;
  permits: { id: string; reference: string; title: string }[];
  ppe: number;
  successors: { id: string; fullName: string; role: Role; sameSites: boolean }[];
}

export const usersApi = {
  list: () => api<AdminUser[]>("/users"),
  rights: () => api<UserRights>("/users/rights"),
  update: (id: string, body: Partial<Pick<User, "fullName" | "email" | "language" | "role" | "isActive" | "siteIds">>) => send<AdminUser>(`/users/${id}`, "PATCH", body),
  invite: (body: { fullName: string; email: string; role: Role; siteIds: string[]; language: string }) => send<InviteResult>("/users/invite", "POST", body),
  reinvite: (id: string) => send<InviteResult>(`/users/${id}/invite`, "POST"),
  approve: (id: string, body: { role: Role; siteIds: string[] }) => send<AdminUser>(`/users/${id}/approve`, "POST", body),
  reject: (id: string, reason: string) => send<AdminUser>(`/users/${id}/reject`, "POST", { reason }),
  unlock: (id: string) => send<AdminUser>(`/users/${id}/unlock`, "POST"),
  logout: (id: string) => send<void>(`/users/${id}/logout`, "POST"),
  removePhoto: (id: string) => send<AdminUser>(`/users/${id}/photo`, "DELETE"),
  resetTotp: (id: string) => send<void>(`/users/${id}/reset-totp`, "POST"),
  /** Ce que la suppression entraîne, à montrer avant de confirmer. */
  departure: (id: string) => api<Departure>(`/users/${id}/departure`),
  remove: (id: string, successorId?: string) => send<void>(`/users/${id}`, "DELETE", successorId ? { successorId } : undefined),
};

export interface AppSettings {
  maxSitesPerUser: number;
  signupEnabled: boolean;
  allowedEmailDomains: string[];
  /** Rafales (km/h) qui arrêtent le levage et le travail en hauteur. */
  windLimit: number;
  /** L'analyse d'un rapport peut faire évacuer un site. */
  autoEvacuation: boolean;
  /** Secondes laissées au déclarant pour l'annuler. */
  autoEvacuationDelay: number;
  /** smtp : envoi réel ; console : codes affichés dans la fenêtre du serveur ; off : fonctions coupées. */
  mail: "smtp" | "console" | "off";
}

export const settingsApi = {
  get: () => api<AppSettings>("/settings"),
  update: (body: Partial<Omit<AppSettings, "mail">>) => send<AppSettings>("/settings", "PATCH", body),
  testMail: (to: string) => send<void>("/settings/test-mail", "POST", { to }),
};
