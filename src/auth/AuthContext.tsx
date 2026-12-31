import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { live } from "../lib/live";
import { ApiError, authApi, deviceStore, setUnauthorizedHandler, tokenStore, WEB_ROLES, type LoginChallenge, type Tokens, type User } from "../lib/api";

interface AuthState {
  user: User | null;
  loading: boolean;
  /** Rend une demande de code sur un nouvel appareil, sinon la personne est connectée. */
  login: (email: string, password: string) => Promise<LoginChallenge | null>;
  verify: (email: string, challengeId: string, code: string) => Promise<void>;
  setUser: (u: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const forget = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);
  /** Ferme aussi la session sur le serveur ; hors ligne, elle expirera seule. */
  const logout = useCallback(() => {
    void authApi.logout().catch(() => undefined);
    forget();
  }, [forget]);

  useEffect(() => {
    setUnauthorizedHandler(forget);
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    authApi.me().then(setUser).catch(forget).finally(() => setLoading(false));
  }, [forget]);

  // Liaison en direct tant que quelqu'un est connecté.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    live.start();
    return () => live.stop();
  }, [userId]);

  const enter = async (t: Tokens) => {
    tokenStore.set(t.accessToken);
    const me = await authApi.me();
    if (!WEB_ROLES.includes(me.role)) {
      logout();
      throw new ApiError(403, "Les inspecteurs utilisent l'application mobile DerrickSafe.", "mobile_only");
    }
    setUser(me);
  };

  const login = async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    if (res.otpRequired) return res;
    await enter(res);
    return null;
  };

  const verify = async (email: string, challengeId: string, code: string) => {
    const res = await authApi.verifyLogin(challengeId, code);
    if (res.deviceToken) deviceStore.set(email, res.deviceToken);
    await enter(res);
  };

  return <AuthContext.Provider value={{ user, loading, login, verify, setUser, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth doit être utilisé dans <AuthProvider>");
  return ctx;
}
