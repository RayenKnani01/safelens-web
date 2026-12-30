import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { answeredOf, DANGERS, since, titleOf, useActiveEmergencies } from "../lib/emergencies";

/** Bandeau en haut de toutes les pages tant qu'une alerte est en cours. */
export function EmergencyBanner() {
  const list = useActiveEmergencies();
  const { pathname } = useLocation();
  const real = list.find((e) => !e.drill);

  // L'onglet du navigateur change aussi : l'alerte se voit même depuis une autre page.
  useEffect(() => {
    const normal = "DerrickSafe · Back-office HSE";
    document.title = real ? `● ${titleOf(real).toUpperCase()} · ${real.siteName}` : normal;
    return () => { document.title = normal; };
  }, [real]);

  return (
    <div role="alert">
      {list.filter((e) => pathname !== `/emergencies/${e.id}`).map((e) => (
        <Link key={e.id} to={`/emergencies/${e.id}`} className={`emg-banner ${e.drill ? "drill" : ""}`}>
          <strong>{titleOf(e)} · {e.siteName}</strong>
          <span>{[e.type === "sos" && `${e.startedBy?.fullName} a besoin d'aide`, e.kind !== "unknown" && DANGERS[e.kind], since(e.startedAt)].filter(Boolean).join(" · ")}</span>
          <span className="emg-banner-count">{answeredOf(e)} sur {e.counts.total} ont répondu</span>
          <span className="emg-banner-go">{e.mine === "waiting" ? "Répondre à l'appel" : "Ouvrir"}</span>
        </Link>
      ))}
    </div>
  );
}
