import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type SelectedSite = {
  state: string;
  district: string;
  taluka?: string;
  lat: number;
  lon: number;
  radiusKm: number;
  label: string;
  pin?: string;
  source: "location" | "district" | "scan";
};

type PinResult = { ok: true } | { ok: false; reason: string };

type SiteCtx = {
  /** Active pinned location. Technology and finance follow this lock. */
  site: SelectedSite | null;
  pins: SelectedSite[];
  pinSite: (site: SelectedSite) => PinResult;
  unpinSite: (id: string) => void;
  activateSite: (id: string) => void;
  setRadius: (radiusKm: number) => void;
  clearSite: () => void;
};

const PINS_KEY = "canopy.pins.v1";
const ACTIVE_KEY = "canopy.activePin.v1";
const LEGACY_KEY = "canopy.site.v1";
export const MAX_PINS = 3;

const Ctx = createContext<SiteCtx | null>(null);

function validSite(value: unknown): value is SelectedSite {
  if (!value || typeof value !== "object") return false;
  const site = value as SelectedSite;
  return Boolean(site.district) && Number.isFinite(site.lat) && Number.isFinite(site.lon) && Number.isFinite(site.radiusKm);
}

export function siteId(site: SelectedSite | null) {
  if (!site) return "";
  return [site.state, site.district, site.lat.toFixed(4), site.lon.toFixed(4), site.pin || ""].join("|");
}

export function siteKey(site: SelectedSite | null) {
  if (!site) return "";
  return [siteId(site), site.radiusKm].join("|");
}

function readPins(): { pins: SelectedSite[]; activeId: string | null } {
  try {
    const raw = localStorage.getItem(PINS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SelectedSite[];
      const pins = Array.isArray(parsed) ? parsed.filter(validSite).slice(0, MAX_PINS) : [];
      const activeId = localStorage.getItem(ACTIVE_KEY);
      const active = pins.some((pin) => siteId(pin) === activeId) ? activeId : pins[0] ? siteId(pins[0]) : null;
      return { pins, activeId: active };
    }
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (!legacy) return { pins: [], activeId: null };
    const parsed = JSON.parse(legacy) as SelectedSite;
    if (!validSite(parsed)) return { pins: [], activeId: null };
    return { pins: [parsed], activeId: siteId(parsed) };
  } catch {
    return { pins: [], activeId: null };
  }
}

function persist(pins: SelectedSite[], activeId: string | null) {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(pins));
    if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
    else localStorage.removeItem(ACTIVE_KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
}

export function locationHref(site: SelectedSite, section = "feedstock") {
  const params = new URLSearchParams({
    state: site.state,
    district: site.district,
    lat: String(site.lat),
    lon: String(site.lon),
    radius: String(site.radiusKm),
  });
  if (site.taluka) params.set("taluka", site.taluka);
  if (site.pin) params.set("pin", site.pin);
  return `/suitability/${section}?${params.toString()}`;
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const initial = typeof localStorage === "undefined" ? { pins: [], activeId: null } : readPins();
  const [pins, setPins] = useState<SelectedSite[]>(initial.pins);
  const [activeId, setActiveId] = useState<string | null>(initial.activeId);
  const pinsRef = useRef(pins);
  pinsRef.current = pins;

  const site = useMemo(() => pins.find((pin) => siteId(pin) === activeId) || null, [pins, activeId]);

  const pinSite = useCallback((next: SelectedSite): PinResult => {
    const id = siteId(next);
    const prev = pinsRef.current;
    const existing = prev.findIndex((pin) => siteId(pin) === id);
    if (existing < 0 && prev.length >= MAX_PINS) {
      return { ok: false, reason: "Three locations are already pinned. Unpin one to add another." };
    }
    const updated =
      existing >= 0
        ? prev.map((pin, index) => (index === existing ? { ...pin, ...next } : pin))
        : [...prev, next];
    pinsRef.current = updated;
    setPins(updated);
    setActiveId(id);
    persist(updated, id);
    return { ok: true };
  }, []);

  const unpinSite = useCallback((id: string) => {
    setPins((prev) => {
      const updated = prev.filter((pin) => siteId(pin) !== id);
      const nextActive = activeId === id ? (updated[0] ? siteId(updated[0]) : null) : activeId;
      setActiveId(nextActive);
      persist(updated, nextActive);
      return updated;
    });
  }, [activeId]);

  const activateSite = useCallback((id: string) => {
    setActiveId((prev) => {
      if (!pins.some((pin) => siteId(pin) === id)) return prev;
      persist(pins, id);
      return id;
    });
  }, [pins]);

  const setRadius = useCallback((radiusKm: number) => {
    if (!Number.isFinite(radiusKm) || radiusKm <= 0) return;
    setPins((prev) => {
      const updated = prev.map((pin) => (siteId(pin) === activeId ? { ...pin, radiusKm } : pin));
      persist(updated, activeId);
      return updated;
    });
  }, [activeId]);

  const clearSite = useCallback(() => {
    setPins([]);
    setActiveId(null);
    persist([], null);
  }, []);

  const value = useMemo(
    () => ({ site, pins, pinSite, unpinSite, activateSite, setRadius, clearSite }),
    [site, pins, pinSite, unpinSite, activateSite, setRadius, clearSite]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSite() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSite outside provider");
  return ctx;
}
