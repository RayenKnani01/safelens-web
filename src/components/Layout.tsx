import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ROLE_LABELS } from "../lib/api";
import { NotificationBell } from "./NotificationBell";

export function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;
  const initials = user.fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">S</span> SafeLens</div>
        <nav>
          <NavLink to="/" end>Tableau de bord</NavLink>
          <NavLink to="/incidents">Incidents</NavLink>
          <NavLink to="/actions">Actions correctives</NavLink>
          <NavLink to="/inspections">Inspections</NavLink>
          <NavLink to="/handovers">Passations</NavLink>
          <div className="nav-sep">Intelligence</div>
          <NavLink to="/assistant">Assistant HSE</NavLink>
          <NavLink to="/monthly">Synthèse mensuelle</NavLink>
          {(user.role === "admin" || user.role === "hse_manager") && <NavLink to="/audit">Journal d'audit</NavLink>}
          {user.role === "admin" && <NavLink to="/users">Utilisateurs</NavLink>}
        </nav>
      </aside>
      {/* data-section choisit la photo du bandeau ; la clé rejoue l’entrée à chaque changement de page. */}
      <div className="main" data-section={pathname.split("/")[1] || "home"}>
        <header className="topbar">
          <div />
          <div className="user">
            <NotificationBell />
            <div className="user-text">
              <strong>{user.fullName}</strong>
              <span className="badge">{ROLE_LABELS[user.role]}</span>
            </div>
            <div className="avatar">{initials}</div>
            <button className="btn ghost" onClick={logout}>Déconnexion</button>
          </div>
        </header>
        <div key={pathname} className="route"><Outlet /></div>
      </div>
    </div>
  );
}
