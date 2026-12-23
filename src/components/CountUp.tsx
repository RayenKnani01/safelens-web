import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/motion";

/** Nombre qui monte jusqu'à sa valeur (« 12 », « 3.5 h »). Tout autre texte (« — ») s'affiche tel quel. */
export function CountUp({ value, ms = 900 }: { value: number | string; ms?: number }) {
  const m = /^(-?\d+(?:\.\d+)?)(.*)$/s.exec(String(value));
  const target = m ? Number(m[1]) : null;
  const [shown, setShown] = useState(target !== null && !reducedMotion() ? 0 : target);
  const from = useRef(0);

  useEffect(() => {
    if (target === null) return;
    if (reducedMotion()) { setShown(target); return; }
    const start = performance.now();
    const a = from.current;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const v = a + (target - a) * (1 - (1 - t) ** 3);
      from.current = v;
      setShown(t < 1 ? v : target);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);

  if (!m || target === null) return <>{value}</>;
  const decimals = m[1].split(".")[1]?.length ?? 0;
  // Le lecteur d'écran lit la vraie valeur, pas les étapes.
  return <><span aria-hidden="true">{(shown ?? target).toFixed(decimals)}{m[2]}</span><span className="sr-only">{value}</span></>;
}
