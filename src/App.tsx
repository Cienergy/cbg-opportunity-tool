import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { DataProvider } from "./lib/DataContext";
import { Layout } from "./components/Layout";
import { HomePage } from "./pages/HomePage";
import { DistrictPage } from "./pages/DistrictPage";
import { ScannerPage } from "./pages/ScannerPage";
import { LocationPage } from "./pages/LocationPage";
import { GaPage } from "./pages/GaPage";
import { ComparePage } from "./pages/ComparePage";
import { ThresholdsPage } from "./pages/ThresholdsPage";
import "./index.css";

export default function App() {
  return (
    <DataProvider>
      <HashRouter>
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
      </HashRouter>
    </DataProvider>
  );
}
