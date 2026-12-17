import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { DataProvider } from "./lib/DataContext";
import { Layout } from "./components/Layout";
import { DistrictPage } from "./pages/DistrictPage";
import { GaPage } from "./pages/GaPage";
import { ScannerPage } from "./pages/ScannerPage";
import { CatchmentPage } from "./pages/CatchmentPage";
import { ComparePage } from "./pages/ComparePage";
import { ThresholdsPage } from "./pages/ThresholdsPage";
import "./index.css";

export default function App() {
  return (
    <DataProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/scan" replace />} />
            <Route path="scan" element={<ScannerPage />} />
            <Route path="district" element={<DistrictPage />} />
            <Route path="gas" element={<GaPage />} />
            <Route path="catchment" element={<CatchmentPage />} />
            <Route path="compare" element={<ComparePage />} />
            <Route path="thresholds" element={<ThresholdsPage />} />
            <Route path="*" element={<Navigate to="/scan" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </DataProvider>
  );
}
