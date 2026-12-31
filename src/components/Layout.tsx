import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ACCOUNT_MANAGERS, authApi, ROLE_LABELS, usersApi } from "../lib/api";
import { useLive, useOnline } from "../lib/live";
import { Avatar } from "./Avatar";
import { EmergencyBanner } from "./EmergencyBanner";
import { NotificationBell } from "./NotificationBell";

/** Demandes de compte que la personne connectée peut valider (relu à chaque page, et en direct). */
function usePending(manager: boolean, page: string) {
  const [n, setN] = useState(0);
  const load = () => { usersApi.list().then((l) => setN(l.filter((u) => u.status === "pending").length)).catch(() => undefined); };
  useEffect(() => {
    if (!manager) return setN(0);
    load();
    window.addEventListener("safelens:accounts", load);
    return () => window.removeEventListener("safelens:accounts", load);
  }, [manager, page]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive(["users"], () => { if (manager) load(); });
  return n;
}

export function Layout() {
  const { user, setUser, logout } = useAuth();
  const online = useOnline();
  const { pathname } = useLocation();
  const manager = !!user && ACCOUNT_MANAGERS.includes(user.role);
  const pending = usePending(manager, pathname);
  // Mon rôle, mes sites ou ma photo changés ailleurs : les menus suivent.
  useLive(["me", "users"], () => { authApi.me().then((me) => { if (JSON.stringify(me) !== JSON.stringify(user)) setUser(me); }).catch(() => undefined); });
  if (!user) return null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><img src="/logo-white.svg" alt="DerrickSafe" width={1784} height={520} /></div>
        <nav>
          <NavLink to="/" end>Tableau de bord</NavLink>
          <NavLink to="/sites">Sites</NavLink>
          <NavLink to="/emergencies">Urgence</NavLink>
          <NavLink to="/weather">Météo</NavLink>
          <NavLink to="/incidents">Incidents</NavLink>
          <NavLink to="/actions">Actions correctives</NavLink>
          <NavLink to="/inspections">Inspections</NavLink>
          <NavLink to="/permits">Permis de travail</NavLink>
          <NavLink to="/ppe">EPI</NavLink>
          <NavLink to="/handovers">Passations</NavLink>
          <div className="nav-sep">Intelligence</div>
          <NavLink to="/assistant">Assistant HSE</NavLink>
          <NavLink to="/monthly">Synthèse mensuelle</NavLink>
          {(user.role === "admin" || user.role === "hse_manager") && <NavLink to="/audit">Journal d'audit</NavLink>}
          {manager && <NavLink to="/users">Utilisateurs{pending > 0 && <span className="nav-count" title="Demandes à valider">{pending}</span>}</NavLink>}
        </nav>
      </aside>
      {/* data-section choisit la photo du bandeau ; la clé rejoue l’entrée à chaque changement de page. */}
      <div className="main" data-section={pathname.split("/")[1] || "home"}>
        <header className="topbar">
          <span className={`live-state ${online ? "on" : ""}`} title={online ? "Les pages se mettent à jour toutes seules" : "Nouvel essai automatique ; les pages se relisent moins souvent"}>{online ? "En direct" : "Connexion en cours"}</span>
          <div className="user">
            <NotificationBell />
            <Link to="/account" className="user-link" title="Mon compte">
              <span className="user-text">
                <strong>{user.fullName}</strong>
                <span className="badge">{ROLE_LABELS[user.role]}</span>
              </span>
              <Avatar name={user.fullName} photo={user.photo} />
            </Link>
            <button className="btn ghost" onClick={logout}>Déconnexion</button>
          </div>
        </header>
        <EmergencyBanner />
        <div key={pathname} className="route"><Outlet /></div>
      </div>
    </div>
  );
}
