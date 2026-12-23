import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { DataProvider } from "./lib/DataContext";
import { SiteProvider } from "./lib/SiteContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import "./index.css";

const ScannerPage = lazy(() =>
  import("./pages/ScannerPage").then((m) => ({ default: m.ScannerPage }))
);
const LocationPage = lazy(() =>
  import("./pages/LocationPage").then((m) => ({ default: m.LocationPage }))
);
const DistrictPage = lazy(() =>
  import("./pages/DistrictPage").then((m) => ({ default: m.DistrictPage }))
);
const GaPage = lazy(() => import("./pages/GaPage").then((m) => ({ default: m.GaPage })));
const ComparePage = lazy(() =>
  import("./pages/ComparePage").then((m) => ({ default: m.ComparePage }))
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

export default function App() {
  return (
    <HashRouter>
      <DataProvider>
        <SiteProvider>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<HomePage />} />
                <Route path="scan" element={<ScannerPage />} />
                <Route path="location" element={<LocationPage />} />
                <Route path="district" element={<DistrictPage />} />
                <Route path="ga" element={<GaPage />} />
                {/* Legacy routes — Gas replaced by Location; GA detail lives at /ga */}
                <Route path="catchment" element={<Navigate to="/location" replace />} />
                <Route path="gas" element={<Navigate to="/location" replace />} />
                <Route path="compare" element={<ComparePage />} />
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
    </HashRouter>
  );
}
