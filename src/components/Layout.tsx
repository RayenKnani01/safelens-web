import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ROLE_LABELS, usersApi } from "../lib/api";
import { Avatar } from "./Avatar";
import { EmergencyBanner } from "./EmergencyBanner";
import { NotificationBell } from "./NotificationBell";

/** Demandes de compte en attente, pour l'administrateur (relu à chaque page et après une décision). */
function usePending(admin: boolean, page: string) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!admin) return;
    const load = () => { usersApi.list().then((l) => setN(l.filter((u) => u.status === "pending").length)).catch(() => undefined); };
    load();
    window.addEventListener("safelens:accounts", load);
    return () => window.removeEventListener("safelens:accounts", load);
  }, [admin, page]);
  return n;
}

export function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const pending = usePending(user?.role === "admin", pathname);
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
          {user.role === "admin" && <NavLink to="/users">Utilisateurs{pending > 0 && <span className="nav-count" title="Demandes à valider">{pending}</span>}</NavLink>}
        </nav>
      </aside>
      {/* data-section choisit la photo du bandeau ; la clé rejoue l’entrée à chaque changement de page. */}
      <div className="main" data-section={pathname.split("/")[1] || "home"}>
        <header className="topbar">
          <div />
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
