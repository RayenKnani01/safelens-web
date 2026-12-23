import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; title: string; text?: string };
const Ctx = createContext<(title: string, text?: string) => void>(() => undefined);

/** Confirmation animée (coche dessinée) après une action réussie. */
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const next = useRef(1);
  const show = useCallback((title: string, text?: string) => setToast({ id: next.current++, title, text }), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div className="toasts" role="status">
        {toast && (
          <div key={toast.id} className="toast" onClick={() => setToast(null)}>
            <svg viewBox="0 0 52 52" width="44" height="44" aria-hidden="true">
              <circle className="toast-ring" cx="26" cy="26" r="24" />
              <path className="toast-check" d="M15 27l8 8 15-17" />
            </svg>
            <div><strong>{toast.title}</strong>{toast.text && <span>{toast.text}</span>}</div>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
