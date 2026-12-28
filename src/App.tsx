import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import { DataProvider } from "./lib/DataContext";
import { LoginPage } from "./pages/LoginPage";
import { SiteProvider } from "./lib/SiteContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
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
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </SiteProvider>
    </DataProvider>
  );
}

function AuthGate() {
  const { state } = useAuth();
  if (state.status === "checking") return <RouteFallback />;
  if (state.status === "signedOut") return <LoginPage configured={state.configured} />;
  return <Desk />;
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </HashRouter>
  );
}
