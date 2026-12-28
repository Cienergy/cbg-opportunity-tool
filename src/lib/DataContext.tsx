import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import type { BusinessMode, ControlParams, Dataset } from "./types";
import { DEFAULT_CBG_STATUSES } from "./types";

type Bootstrap = {
  generatedAt?: string;
  product?: string;
  meta?: Dataset["meta"];
  controlDefaults?: Partial<ControlParams>;
};

type DataCtx = {
  data: Dataset | null;
  /** Lightweight counts for Home/shell before the full dataset arrives */
  meta: Dataset["meta"] | null;
  generatedAt: string | undefined;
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
  /** Prefetch full dataset (e.g. nav hover) without waiting for route change */
  ensureDataset: () => void;
  /** Load the full dataset and return it, for export from Home. */
  awaitDataset: () => Promise<Dataset>;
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

function isHomePath(pathname: string) {
  return pathname === "/" || pathname === "";
}

let datasetPromise: Promise<Dataset> | null = null;
let onUnauthorized: () => void = () => {};

async function fetchDeskData<T>(file: "bootstrap" | "dataset"): Promise<T> {
  const res = await fetch(`/api/data?file=${file}`, { credentials: "same-origin" });
  if (res.status === 401) {
    onUnauthorized();
    throw new Error("Your session ended. Sign in again.");
  }
  if (!res.ok) throw new Error(`Failed to load ${file} (${res.status})`);
  return (await res.json()) as T;
}

function fetchDataset(): Promise<Dataset> {
  if (!datasetPromise) {
    datasetPromise = fetchDeskData<Dataset>("dataset")
      .catch((err) => {
        datasetPromise = null;
        throw err;
      });
  }
  return datasetPromise;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { sessionExpired } = useAuth();
  useEffect(() => {
    onUnauthorized = sessionExpired;
  }, [sessionExpired]);
  const [data, setData] = useState<Dataset | null>(null);
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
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
  const idleHandle = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const json = await fetchDeskData<Bootstrap>("bootstrap");
        if (cancelled) return;
        setBootstrap(json);
        if (json.controlDefaults) setParams(normalizeParams(json.controlDefaults));
      } catch {
        /* full dataset still loads */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadFull = useCallback(async () => {
    if (data) return;
    setLoading(true);
    setError(null);
    try {
      const json = await fetchDataset();
      setData(json);
      setParams(normalizeParams(json.controlDefaults));
      setBootstrap((prev) => prev ?? { generatedAt: json.generatedAt, meta: json.meta });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [data]);

  const ensureDataset = useCallback(() => {
    void loadFull();
  }, [loadFull]);

  const awaitDataset = useCallback(async () => {
    const json = await fetchDataset();
    setData((prev) => prev ?? json);
    setParams((prev) => (data ? prev : normalizeParams(json.controlDefaults)));
    setLoading(false);
    return json;
  }, [data]);

  useEffect(() => {
    if (data) {
      setLoading(false);
      return;
    }

    if (!isHomePath(pathname)) {
      void loadFull();
      return;
    }

    // Home: let the shell paint first; full 3.8 MB dataset waits a beat, then idle.
    const startDeferred = () => {
      void loadFull();
    };
    let idleId: number | null = null;
    const timer = window.setTimeout(() => {
      const ric = window.requestIdleCallback;
      if (typeof ric === "function") {
        idleId = ric(startDeferred, { timeout: 2500 });
        idleHandle.current = idleId;
      } else {
        startDeferred();
      }
    }, 1200);
    return () => {
      window.clearTimeout(timer);
      if (idleId != null) window.cancelIdleCallback?.(idleId);
      else if (idleHandle.current != null) window.cancelIdleCallback?.(idleHandle.current);
    };
  }, [pathname, data, loadFull]);

  useEffect(() => {
    try {
      localStorage.setItem("canopy.compareIds", JSON.stringify(compareIds));
    } catch {
      /* ignore quota */
    }
  }, [compareIds]);

  const meta = data?.meta ?? bootstrap?.meta ?? null;
  const generatedAt = data?.generatedAt ?? bootstrap?.generatedAt;

  const value = useMemo(
    () => ({
      data,
      meta,
      generatedAt,
      loading: !data && (loading || !isHomePath(pathname)),
      error,
      params,
      setParams,
      resetParams: () => {
        const defaults = data?.controlDefaults ?? bootstrap?.controlDefaults;
        if (defaults) setParams(normalizeParams(defaults));
      },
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
      ensureDataset,
      awaitDataset,
    }),
    [
      data,
      meta,
      generatedAt,
      loading,
      pathname,
      error,
      params,
      mode,
      compareIds,
      bootstrap,
      ensureDataset,
      awaitDataset,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useData outside provider");
  return ctx;
}

export { DEFAULT_CBG_STATUSES };
