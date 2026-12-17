import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { BusinessMode, ControlParams, Dataset } from "./types";
import { DEFAULT_CBG_STATUSES } from "./types";

type DataCtx = {
  data: Dataset | null;
  loading: boolean;
  error: string | null;
  params: ControlParams;
  setParams: (p: ControlParams) => void;
  resetParams: () => void;
  mode: BusinessMode;
  setMode: (m: BusinessMode) => void;
  compareIds: string[];
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
};

const Ctx = createContext<DataCtx | null>(null);

const fallbackParams: ControlParams = {
  netCbgDemandTpd: 3,
  netBiomassSurplusKtpa: 50,
  netEstDemand5yTpd: 10,
  nearestPipelineKm: 3000,
  distanceFromLargeCityKm: 0,
  strawBlendPct: 0,
  industrialBlendPct: 0,
  energyCropBlendPct: 0,
  nearbyGaLimit: 8,
  pipelineDirectKm: 75,
  pipelineCascadeKm: 300,
  competitorDefaultTpd: 30,
  sawdustCollectionPct: 80,
  pillarWeightsCbg: { demand: 30, biomass: 30, pipeline: 25, competition: 15 },
  pillarWeightsPellet: { offtake: 25, surplus: 40, competition: 25, logistics: 10 },
  cbgStatuses: ["Functional", "Completed", "Under Construction"],
};

function normalizeParams(raw: Partial<ControlParams> | undefined): ControlParams {
  return {
    ...fallbackParams,
    ...raw,
    pillarWeightsCbg: { ...fallbackParams.pillarWeightsCbg, ...raw?.pillarWeightsCbg },
    pillarWeightsPellet: { ...fallbackParams.pillarWeightsPellet, ...raw?.pillarWeightsPellet },
    cbgStatuses: raw?.cbgStatuses?.length ? raw.cbgStatuses : fallbackParams.cbgStatuses,
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Dataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useState<ControlParams>(fallbackParams);
  const [mode, setMode] = useState<BusinessMode>("cbg");
  const [compareIds, setCompareIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("canopy.compareIds");
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(0, 3) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/dataset.json`);
        if (!res.ok) throw new Error(`Failed to load dataset (${res.status})`);
        const json = (await res.json()) as Dataset;
        if (cancelled) return;
        setData(json);
        setParams(normalizeParams(json.controlDefaults));
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("canopy.compareIds", JSON.stringify(compareIds));
    } catch {
      /* ignore quota */
    }
  }, [compareIds]);

  const value = useMemo(
    () => ({
      data,
      loading,
      error,
      params,
      setParams,
      resetParams: () => data && setParams(normalizeParams(data.controlDefaults)),
      mode,
      setMode,
      compareIds,
      toggleCompare: (id: string) =>
        setCompareIds((prev) => {
          if (prev.includes(id)) return prev.filter((x) => x !== id);
          if (prev.length >= 3) return [...prev.slice(1), id];
          return [...prev, id];
        }),
      clearCompare: () => setCompareIds([]),
    }),
    [data, loading, error, params, mode, compareIds]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useData outside provider");
  return ctx;
}

export { DEFAULT_CBG_STATUSES };
