import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { DataProvider } from "./lib/DataContext";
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
const ThresholdsPage = lazy(() =>
  import("./pages/ThresholdsPage").then((m) => ({ default: m.ThresholdsPage }))
);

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
              <Route path="thresholds" element={<ThresholdsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </DataProvider>
    </HashRouter>
  );
}
