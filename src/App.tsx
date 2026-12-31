import { AssistantPage } from "./pages/AssistantPage";
import { AuditPage } from "./pages/AuditPage";
import { HandoversPage } from "./pages/HandoversPage";
import { InspectionsPage } from "./pages/InspectionsPage";
import { MonthlyPage } from "./pages/MonthlyPage";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { ACCOUNT_MANAGERS } from "./lib/api";
import { ToastProvider } from "./components/Toast";
import { AccountPage } from "./pages/AccountPage";
import { ActionsPage } from "./pages/ActionsPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EmergenciesPage } from "./pages/EmergenciesPage";
import { EmergencyDetailPage } from "./pages/EmergencyDetailPage";
import { ForgotPage } from "./pages/ForgotPage";
import { IncidentDetailPage } from "./pages/IncidentDetailPage";
import { IncidentsPage } from "./pages/IncidentsPage";
import { InvitationPage } from "./pages/InvitationPage";
import { LoginPage } from "./pages/LoginPage";
import { PermitDetailPage } from "./pages/PermitDetailPage";
import { PermitsPage } from "./pages/PermitsPage";
import { PpePage } from "./pages/PpePage";
import { RegisterPage } from "./pages/RegisterPage";
import { SitePage } from "./pages/SitePage";
import { SitesPage } from "./pages/SitesPage";
import { SiteWeatherPage } from "./pages/SiteWeatherPage";
import { WeatherPage } from "./pages/WeatherPage";
import { UsersPage } from "./pages/UsersPage";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot" element={<ForgotPage />} />
          <Route path="/invitation" element={<InvitationPage />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route index element={<DashboardPage />} />
            <Route path="sites" element={<SitesPage />} />
            <Route path="sites/:id" element={<SitePage />} />
            <Route path="incidents" element={<IncidentsPage />} />
            <Route path="incidents/:id" element={<IncidentDetailPage />} />
            <Route path="actions" element={<ActionsPage />} />
            <Route path="inspections" element={<InspectionsPage />} />
            <Route path="emergencies" element={<EmergenciesPage />} />
            <Route path="emergencies/:id" element={<EmergencyDetailPage />} />
            <Route path="weather" element={<WeatherPage />} />
            <Route path="weather/:id" element={<SiteWeatherPage />} />
            <Route path="permits" element={<PermitsPage />} />
            <Route path="permits/:id" element={<PermitDetailPage />} />
            <Route path="ppe" element={<PpePage />} />
            <Route path="handovers" element={<HandoversPage />} />
            <Route path="assistant" element={<AssistantPage />} />
            <Route path="monthly" element={<MonthlyPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="audit" element={<RequireAuth roles={["admin", "hse_manager"]}><AuditPage /></RequireAuth>} />
            <Route path="users" element={<RequireAuth roles={ACCOUNT_MANAGERS}><UsersPage /></RequireAuth>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
