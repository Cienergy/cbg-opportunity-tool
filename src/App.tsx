import { lazy, Suspense, type ReactNode } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import { DataProvider } from "./lib/DataContext";
import { FirstPasswordPage, LoginPage } from "./pages/LoginPage";
import { SiteProvider } from "./lib/SiteContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { LandingPage } from "./pages/LandingPage";
import type { SuitabilitySection } from "./pages/LocationPage";
import "./index.css";

const ScannerPage = lazy(() =>
  import("./pages/ScannerPage").then((m) => ({ default: m.ScannerPage }))
);
const LocationPage = lazy(() =>
  import("./pages/LocationPage").then((m) => ({ default: m.LocationPage }))
);
const GaPage = lazy(() => import("./pages/GaPage").then((m) => ({ default: m.GaPage })));
const ComparePinsPage = lazy(() =>
  import("./pages/ComparePinsPage").then((m) => ({ default: m.ComparePinsPage }))
);
const PlantPage = lazy(() => import("./pages/PlantPage").then((m) => ({ default: m.PlantPage })));
const FinancePage = lazy(() => import("./pages/FinancePage").then((m) => ({ default: m.FinancePage })));
const InventoryPage = lazy(() =>
  import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage }))
);
const EarthworksPage = lazy(() =>
  import("./pages/EarthworksPage").then((m) => ({ default: m.EarthworksPage }))
);
const CarbonPage = lazy(() => import("./pages/CarbonPage").then((m) => ({ default: m.CarbonPage })));
const AccountPage = lazy(() => import("./pages/AccountPage").then((m) => ({ default: m.AccountPage })));
const UsersPage = lazy(() => import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })));

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted">
      Loading workspace…
    </div>
  );
}

function KeepSearch({ to }: { to: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}`} replace />;
}

function SuitabilityRoute({ section }: { section: SuitabilitySection }) {
  return <LocationPage section={section} />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user?.role === "admin" ? children : <Navigate to="/" replace />;
}

function Desk() {
  return (
    <DataProvider>
      <SiteProvider>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="scan" element={<ScannerPage />} />
              <Route path="suitability" element={<KeepSearch to="/suitability/feedstock" />} />
              <Route path="suitability/feedstock" element={<SuitabilityRoute section="feedstock" />} />
              <Route path="suitability/demand" element={<SuitabilityRoute section="demand" />} />
              <Route path="suitability/competition" element={<SuitabilityRoute section="competition" />} />
              <Route path="suitability/cultivation" element={<SuitabilityRoute section="cultivation" />} />
              <Route path="location" element={<KeepSearch to="/suitability/feedstock" />} />
              <Route path="district" element={<KeepSearch to="/suitability/feedstock" />} />
              <Route path="ga" element={<GaPage />} />
              <Route path="catchment" element={<KeepSearch to="/suitability/feedstock" />} />
              <Route path="gas" element={<KeepSearch to="/suitability/feedstock" />} />
              <Route path="compare" element={<ComparePinsPage />} />
              <Route path="technology" element={<PlantPage />} />
              <Route path="plant" element={<Navigate to="/technology" replace />} />
              <Route path="finance" element={<FinancePage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="earthworks" element={<EarthworksPage />} />
              <Route path="carbon" element={<CarbonPage />} />
              <Route path="thresholds" element={<Navigate to="/inventory" replace />} />
              <Route path="account" element={<AccountPage />} />
              <Route
                path="users"
                element={
                  <AdminOnly>
                    <UsersPage />
                  </AdminOnly>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </SiteProvider>
    </DataProvider>
  );
}

/** Only in-app paths, so the login page can't be used to send people elsewhere. */
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/login") ? value : "/";
}

function LoginRoute() {
  const { state } = useAuth();
  const [params] = useSearchParams();
  if (state.status === "signedIn") return <Navigate to={safeNext(params.get("next"))} replace />;
  return <LoginPage configured={state.status === "signedOut" ? state.configured : true} />;
}

function SignedOut() {
  const { pathname, search } = useLocation();
  if (pathname === "/") return <LandingPage />;
  return <Navigate to={`/login?next=${encodeURIComponent(`${pathname}${search}`)}`} replace />;
}

function AppRoutes() {
  const { state } = useAuth();
  if (state.status === "checking") return <RouteFallback />;
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route
        path="*"
        element={
          state.status === "signedOut" ? (
            <SignedOut />
          ) : state.user.mustChangePassword ? (
            <FirstPasswordPage />
          ) : (
            <Desk />
          )
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </HashRouter>
  );
}
