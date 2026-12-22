import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type SelectedSite = {
  state: string;
  district: string;
  lat: number;
  lon: number;
  radiusKm: number;
  label: string;
  pin?: string;
  source: "location" | "district" | "scan";
};

type SiteCtx = {
  site: SelectedSite | null;
  setSite: (site: SelectedSite) => void;
  clearSite: () => void;
};

const KEY = "canopy.site.v1";
const Ctx = createContext<SiteCtx | null>(null);

function readSite(): SelectedSite | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SelectedSite;
    if (!parsed?.district || !Number.isFinite(parsed.lat) || !Number.isFinite(parsed.lon)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function siteKey(site: SelectedSite | null) {
  if (!site) return "";
  return [site.state, site.district, site.lat.toFixed(4), site.lon.toFixed(4), site.radiusKm, site.pin || ""].join("|");
}

export function locationHref(site: SelectedSite) {
  const params = new URLSearchParams({
    state: site.state,
    district: site.district,
    lat: String(site.lat),
    lon: String(site.lon),
    radius: String(site.radiusKm),
  });
  if (site.pin) params.set("pin", site.pin);
  return `/location?${params.toString()}`;
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const [site, setSiteState] = useState<SelectedSite | null>(() =>
    typeof localStorage === "undefined" ? null : readSite()
  );

  const setSite = useCallback((next: SelectedSite) => {
    setSiteState((prev) => {
      if (prev && siteKey(prev) === siteKey(next) && prev.label === next.label) return prev;
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const clearSite = useCallback(() => {
    setSiteState(null);
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ site, setSite, clearSite }), [site, setSite, clearSite]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSite() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSite outside provider");
  return ctx;
}
