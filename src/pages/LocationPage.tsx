import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin } from "lucide-react";
import { LocationMap } from "../components/LocationMap";
import {
  BarRow,
  KpiStrip,
  MapDrawer,
  MapInspector,
  MapStage,
  PanelSection,
  StatTile,
  glass,
  type Kpi,
} from "../components/MapStage";
import { PlaceSearch } from "../components/PlaceSearch";
import { Button, Fold, Input, Stat } from "../components/ui";
import { DprExportButton } from "../components/DprExportButton";
import { useData } from "../lib/DataContext";
import { siteId, useSite } from "../lib/SiteContext";
import { BASEMAP_OPTIONS, type BasemapId } from "../lib/basemaps";
import { bhuvanLulcForState } from "../lib/bhuvanLayers";
import { EARTH_OBS_SOURCES } from "../lib/earthObs";
import { fetchAgroBundle, latestNdvi, type AgroBundle } from "../lib/liveData";
import { buildGasCatchment } from "../lib/gasCatchment";
import {
  buildLocationCatchment,
  dominantCrop,
  residueStreams,
  type LocationCatchment,
} from "../lib/locationCatchment";
import { DESKTOP_QUERY, matchesMedia, useMediaQuery } from "../lib/useMediaQuery";
import {
  defaultTaluka,
  findTaluka,
  nearestTaluka,
  talukaKey,
} from "../lib/talukaSelect";
import { findDistrictInState, matchesState, type District, type Taluka } from "../lib/types";
import type { MapMarker } from "../components/LocationMap";
import { cn, fmt } from "../lib/utils";

export type SuitabilitySection = "feedstock" | "demand" | "competition" | "cultivation";

function liveCaption(agro: AgroBundle) {
  const parts = ["Agromonitoring NDVI · soil · weather at this PIN"];
  const scene = agro.ndvi.at(-1)?.dt;
  if (scene) {
    parts.push(
      `NDVI scene ${new Date(`${scene}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
    );
  }
  if (agro.fetchedAt) {
    parts.push(
      `updated ${new Date(agro.fetchedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
    );
  }
  return parts.join(" · ");
}

export function LocationPage({ section = "feedstock" }: { section?: SuitabilitySection }) {
  const { data, params, mode, loading, error } = useData();
  const { site, pins, pinSite, unpinSite, activateSite, setRadius } = useSite();
  const [pinNote, setPinNote] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [radiusKm, setRadiusKm] = useState(() => {
    const r = Number(searchParams.get("radius") || "");
    if (Number.isFinite(r) && r > 0) return r;
    if (site?.radiusKm) return site.radiusKm;
    return mode === "pellet" ? 175 : 50;
  });
  const [latDraft, setLatDraft] = useState("");
  const [lonDraft, setLonDraft] = useState("");
  const [pinDraft, setPinDraft] = useState(() => searchParams.get("pin") || "");
  const [basemap, setBasemap] = useState<BasemapId>("muted");
  const [bhuvan, setBhuvan] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(() => matchesMedia(DESKTOP_QUERY));
  const [coordsOpen, setCoordsOpen] = useState(false);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [inspectKey, setInspectKey] = useState<string | null>(null);
  const [inspectAgro, setInspectAgro] = useState<AgroBundle | null>(null);
  const [inspectAgroLoading, setInspectAgroLoading] = useState(false);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const roomy = useMediaQuery("(min-width: 1280px)");
  const layers = {
    feedstock: true,
    competition: true,
    gasDemand: true,
    napier: section === "cultivation",
    bhuvan,
  };
  const [agro, setAgro] = useState<AgroBundle | null>(null);
  const [agroLoading, setAgroLoading] = useState(false);

  const state = searchParams.get("state") || "";
  const district = searchParams.get("district") || "";
  const talukaName = searchParams.get("taluka") || "";
  const pinLat = searchParams.get("lat");
  const pinLon = searchParams.get("lon");
  const pinLabel = searchParams.get("pin") || "";
  const activeKey = siteId(site);
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  const pinnedHere = Boolean(
    site &&
      pinLat &&
      pinLon &&
      Math.abs(site.lat - Number(pinLat)) < 0.0002 &&
      Math.abs(site.lon - Number(pinLon)) < 0.0002
  );

  const loadedPin = useRef<string | null>(null);
  // Open the active pin on a blank suitability visit, and follow a header switch.
  // A point the user is already reading stays put until they pin it or switch pins.
  useEffect(() => {
    if (!site) return;
    const switched = loadedPin.current !== null && loadedPin.current !== activeKey;
    const blank = !searchParams.get("lat") && !searchParams.get("state");
    if (!switched && !(blank && loadedPin.current === null)) {
      loadedPin.current = activeKey;
      return;
    }
    loadedPin.current = activeKey;
    const next = new URLSearchParams();
    next.set("state", site.state);
    next.set("district", site.district);
    if (site.taluka) next.set("taluka", site.taluka);
    next.set("lat", String(site.lat));
    next.set("lon", String(site.lon));
    next.set("radius", String(site.radiusKm));
    if (site.pin) next.set("pin", site.pin);
    setRadiusKm(site.radiusKm);
    setSearchParams(next, { replace: true });
  }, [activeKey, site, searchParams, setSearchParams]);

  // Follow the coordinates in the URL. Do not re-run this when the active pin
  // changes: a header switch updates the active pin before the URL, and the
  // previous coordinates would immediately switch the pin back.
  useEffect(() => {
    if (!pinLat || !pinLon) return;
    const match = pins.find(
      (pin) =>
        Math.abs(pin.lat - Number(pinLat)) < 0.0002 && Math.abs(pin.lon - Number(pinLon)) < 0.0002
    );
    if (match && siteId(match) !== activeKeyRef.current) activateSite(siteId(match));
  }, [pinLat, pinLon, pins, activateSite]);

  const followedRadius = useRef<number | null>(null);
  useEffect(() => {
    if (!site || !pinnedHere) {
      followedRadius.current = site?.radiusKm ?? null;
      return;
    }
    if (followedRadius.current == null || followedRadius.current === site.radiusKm) {
      followedRadius.current = site.radiusKm;
      return;
    }
    followedRadius.current = site.radiusKm;
    setRadiusKm(site.radiusKm);
    const next = new URLSearchParams(searchParams);
    next.set("radius", String(site.radiusKm));
    setSearchParams(next, { replace: true });
  }, [site, pinnedHere, searchParams, setSearchParams]);

  useEffect(() => {
    const r = Number(searchParams.get("radius") || "");
    if (Number.isFinite(r) && r > 0) setRadiusKm(r);
  }, [searchParams]);

  useEffect(() => {
    if (pinLat && Number.isFinite(Number(pinLat))) setLatDraft(Number(pinLat).toFixed(5));
    if (pinLon && Number.isFinite(Number(pinLon))) setLonDraft(Number(pinLon).toFixed(5));
    if (pinLabel) setPinDraft(pinLabel);
  }, [pinLat, pinLon, pinLabel]);

  const selectedDistrict = useMemo(() => {
    if (!data) return null;
    if (state && district) {
      return findDistrictInState(data.districts, state, district);
    }
    if (state) {
      const pool = data.districts.filter((d) => matchesState(d.state, state));
      return pool.find((d) => d.hasLocationCoverage && d.lat != null) || pool[0] || null;
    }
    return data.districts.find((d) => d.hasLocationCoverage && d.lat != null) || data.districts[0] || null;
  }, [data, state, district]);

  // District-only links open on that district's default taluka.
  useEffect(() => {
    if (!data || !selectedDistrict || pinLat || pinLon || talukaName) return;
    const chosen = defaultTaluka(data.talukas || [], data.districts, selectedDistrict);
    if (!chosen?.taluka || chosen.lat == null || chosen.lon == null) return;
    const next = new URLSearchParams(searchParams);
    next.set("state", selectedDistrict.state || state);
    next.set("district", selectedDistrict.district || district);
    next.set("taluka", chosen.taluka);
    next.set("lat", String(chosen.lat));
    next.set("lon", String(chosen.lon));
    if (!next.get("radius")) next.set("radius", String(radiusKm));
    setSearchParams(next, { replace: true });
  }, [
    data,
    selectedDistrict,
    pinLat,
    pinLon,
    talukaName,
    searchParams,
    setSearchParams,
    state,
    district,
    radiusKm,
  ]);

  const selectedTaluka = useMemo(() => {
    if (!data || !selectedDistrict) return null;
    const named = findTaluka(
      data.talukas || [],
      data.districts,
      selectedDistrict.state,
      selectedDistrict.district,
      talukaName
    );
    if (named) return named;
    if (pinLat && pinLon) {
      const near = nearestTaluka(data.talukas || [], Number(pinLat), Number(pinLon));
      if (
        near &&
        findDistrictInState(data.districts, near.state, near.district)?.district ===
          selectedDistrict.district
      ) {
        return near;
      }
      return null;
    }
    return defaultTaluka(data.talukas || [], data.districts, selectedDistrict);
  }, [data, selectedDistrict, talukaName, pinLat, pinLon]);

  // Keep lat/lon fields filled from the selected taluka when the URL has no pin yet
  useEffect(() => {
    if (pinLat && pinLon) return;
    const lat = selectedTaluka?.lat ?? selectedDistrict?.lat;
    const lon = selectedTaluka?.lon ?? selectedDistrict?.lon;
    if (lat == null || lon == null) {
      setLatDraft("");
      setLonDraft("");
      return;
    }
    setLatDraft(lat.toFixed(5));
    setLonDraft(lon.toFixed(5));
  }, [
    pinLat,
    pinLon,
    selectedTaluka?.lat,
    selectedTaluka?.lon,
    selectedTaluka?.taluka,
    selectedDistrict?.lat,
    selectedDistrict?.lon,
    selectedDistrict?.district,
  ]);

  const center = useMemo(() => {
    const place =
      selectedTaluka?.taluka || selectedDistrict?.district || "Selected point";
    if (pinLat && pinLon) {
      return {
        lat: Number(pinLat),
        lon: Number(pinLon),
        label: pinDraft.trim() ? `PIN ${pinDraft.trim()}` : place,
      };
    }
    if (selectedTaluka?.lat != null && selectedTaluka?.lon != null) {
      return {
        lat: selectedTaluka.lat,
        lon: selectedTaluka.lon,
        label: selectedTaluka.taluka || place,
      };
    }
    if (selectedDistrict?.lat != null && selectedDistrict?.lon != null) {
      return {
        lat: selectedDistrict.lat,
        lon: selectedDistrict.lon,
        label: `${selectedDistrict.district}`,
      };
    }
    return {
      lat: 22.3,
      lon: 72.9,
      label: place,
    };
  }, [pinLat, pinLon, selectedDistrict, selectedTaluka, pinDraft]);

  useEffect(() => {
    let cancelled = false;
    setAgroLoading(true);
    fetchAgroBundle(center.lat, center.lon)
      .then((b) => {
        if (!cancelled) setAgro(b);
      })
      .catch(() => {
        if (!cancelled) setAgro(null);
      })
      .finally(() => {
        if (!cancelled) setAgroLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [center.lat, center.lon]);

  const live = useMemo(
    () => ({
      ndviMean: latestNdvi(agro),
      soilMoisture: agro?.soil?.moisture ?? null,
      tempC: agro?.weather?.tempC ?? null,
    }),
    [agro]
  );

  const districtPoints = useMemo(() => districtPointMap(data?.districts || [], data?.talukas || []), [data]);

  const catchment = useMemo(() => {
    if (!data || !selectedDistrict) return null;
    return buildLocationCatchment({
      center,
      radiusKm,
      talukas: data.talukas || [],
      districts: data.districts,
      plants: data.plants,
      pellets: data.pelletUnits || [],
      closed: data.closedPlants || [],
      mills: data.sugarMills || [],
      sawmills: data.sawmills || [],
      host: selectedDistrict,
      params,
      mode,
    });
  }, [data, selectedDistrict, center, radiusKm, params, mode]);

  const gasCatchment = useMemo(() => {
    if (!data || !selectedDistrict || !catchment) return null;
    return buildGasCatchment(
      selectedDistrict,
      data.gas || [],
      catchment.districtsHit,
      params.nearbyGaLimit ?? 8
    );
  }, [data, selectedDistrict, catchment, params.nearbyGaLimit]);

  const inspected = useMemo(
    () =>
      inspectKey && catchment
        ? catchment.talukas.find((t) => talukaKey(t) === inspectKey) || null
        : null,
    [catchment, inspectKey]
  );
  const inspectLat = inspected?.lat ?? null;
  const inspectLon = inspected?.lon ?? null;
  useEffect(() => {
    if (inspectLat == null || inspectLon == null) {
      setInspectAgro(null);
      return;
    }
    let cancelled = false;
    setInspectAgroLoading(true);
    fetchAgroBundle(inspectLat, inspectLon)
      .then((b) => {
        if (!cancelled) setInspectAgro(b);
      })
      .catch(() => {
        if (!cancelled) setInspectAgro(null);
      })
      .finally(() => {
        if (!cancelled) setInspectAgroLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inspectLat, inspectLon]);

  const inspect = useCallback(
    (key: string) => {
      setInspectKey(key);
      if (!roomy) setDrawerOpen(false);
    },
    [roomy]
  );
  const closeInspector = useCallback(() => setInspectKey(null), []);

  const currentSite = () => {
    if (!selectedDistrict) return null;
    const mapped = districtPoints.get(districtKey(selectedDistrict.state, selectedDistrict.district));
    const lat = center.lat ?? selectedDistrict.lat ?? mapped?.lat;
    const lon = center.lon ?? selectedDistrict.lon ?? mapped?.lon;
    return {
      state: selectedDistrict.state || state,
      district: selectedDistrict.district || district,
      taluka: selectedTaluka?.taluka || undefined,
      lat,
      lon,
      radiusKm,
      label:
        pinLabel ||
        selectedTaluka?.taluka ||
        selectedDistrict.district ||
        center.label ||
        "Location",
      pin: pinLabel || undefined,
      source: "location" as const,
    };
  };

  const applyCoords = () => {
    const lat = Number(latDraft);
    const lon = Number(lonDraft);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
    const next = new URLSearchParams(searchParams);
    next.set("lat", String(lat));
    next.set("lon", String(lon));
    next.set("radius", String(radiusKm));
    if (pinDraft.trim()) next.set("pin", pinDraft.trim());
    else next.delete("pin");
    if (state) next.set("state", state);
    if (district) next.set("district", district);
    const near =
      data && Number.isFinite(lat) && Number.isFinite(lon)
        ? nearestTaluka(data.talukas || [], lat, lon)
        : null;
    if (near?.taluka) {
      const host = data ? findDistrictInState(data.districts, near.state, near.district) : null;
      next.set("state", host?.state || near.state || state);
      next.set("district", host?.district || near.district || district);
      next.set("taluka", near.taluka);
    } else {
      next.delete("taluka");
    }
    setSearchParams(next);
  };

  const jumpPlace = (nextState: string, nextDistrict: string, nextTaluka?: string | null) => {
    const d = data ? findDistrictInState(data.districts, nextState, nextDistrict) : null;
    const hostState = d?.state || nextState;
    const hostDistrict = d?.district || nextDistrict;
    const chosen =
      data && nextTaluka
        ? findTaluka(data.talukas || [], data.districts, hostState, hostDistrict, nextTaluka)
        : data
          ? defaultTaluka(data.talukas || [], data.districts, d)
          : null;
    const next = new URLSearchParams();
    next.set("state", hostState);
    next.set("district", hostDistrict);
    next.set("radius", String(radiusKm));
    const lat = chosen?.lat ?? d?.lat;
    const lon = chosen?.lon ?? d?.lon;
    if (chosen?.taluka) next.set("taluka", chosen.taluka);
    if (lat != null && lon != null) {
      next.set("lat", String(lat));
      next.set("lon", String(lon));
      setLatDraft(String(lat));
      setLonDraft(String(lon));
    } else {
      next.delete("lat");
      next.delete("lon");
    }
    setSearchParams(next);
  };

  if (loading) return <div className="py-16 text-center text-muted">Loading location…</div>;
  if (error || !data || !selectedDistrict || !catchment) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const activeState = state || selectedDistrict.state || "";

  const isPellet = mode === "pellet";
  const viewedPin =
    pins.find(
      (pin) =>
        Math.abs(pin.lat - center.lat) < 0.0002 && Math.abs(pin.lon - center.lon) < 0.0002
    ) || null;
  const competitionPlants: MapMarker[] =
    layers.competition && !isPellet
      ? catchment.plants.flatMap((plant, index) => {
          const point = districtPoints.get(districtKey(plant.state, plant.district));
          if (!point) return [];
          const angle = (index % 8) * (Math.PI / 4);
          const step = 0.035 + (index % 3) * 0.012;
          return [
            {
              lat: point.lat + Math.sin(angle) * step,
              lon: point.lon + Math.cos(angle) * step,
              label: `${plant.plantName || "CBG plant"} · ${plant.viaDistrict}`,
            },
          ];
        })
      : [];
  const demandMarkers: MapMarker[] = layers.gasDemand
    ? catchment.districtsHit.flatMap((row) => {
        const point = districtPoints.get(districtKey(row.state, row.district));
        if (!point || !(row.currentDemandTpd > 0)) return [];
        return [
          {
            lat: point.lat,
            lon: point.lon,
            weight: row.currentDemandTpd,
            label: `${row.district} · ${row.currentDemandTpd.toFixed(1)} TPD gas demand`,
          },
        ];
      })
    : [];

  const kpis = locationKpis({
    section,
    isPellet,
    radiusKm,
    catchment,
    host: selectedDistrict,
    ndvi: live.ndviMean,
    soilMoisture: live.soilMoisture,
    sample: Boolean(agro?.sample),
  });
  const placeLabel = `${selectedTaluka?.taluka ? `${selectedTaluka.taluka}, ` : ""}${selectedDistrict.district}, ${selectedDistrict.state}`;
  const pinTalukaKey = selectedTaluka ? talukaKey(selectedTaluka) : null;
  const maxSurplus = Math.max(1, ...catchment.talukas.map((t) => t.totalSurplusKtpa || 0));
  const inspectedPin = inspected
    ? pins.find(
        (pin) =>
          inspected.lat != null &&
          inspected.lon != null &&
          Math.abs(pin.lat - inspected.lat) < 0.0002 &&
          Math.abs(pin.lon - inspected.lon) < 0.0002
      ) || null
    : null;
  const mapInset = isDesktop
    ? { top: 56, left: drawerOpen ? 352 : 56, right: inspected ? 372 : 0 }
    : { top: 56, bottom: 48 };

  return (
    <div className="space-y-4">
      <MapStage>
        <div className="absolute inset-0">
          <LocationMap
            center={center}
            radiusKm={radiusKm}
            talukas={layers.feedstock ? catchment.talukas : []}
            napierTalukas={layers.napier ? catchment.talukas : []}
            pellets={isPellet && layers.competition ? catchment.pellets : []}
            closed={isPellet && layers.competition ? catchment.closed : []}
            plants={competitionPlants}
            demand={demandMarkers}
            showBhuvan={layers.bhuvan}
            bhuvanLayer={bhuvanLulcForState(selectedDistrict.state)}
            basemap={basemap}
            inset={mapInset}
            highlightKey={hoverKey}
            selectedKey={inspectKey}
            onTalukaHover={setHoverKey}
            onTalukaClick={inspect}
            onPick={(lat, lon) => {
              setLatDraft(lat.toFixed(5));
              setLonDraft(lon.toFixed(5));
              const next = new URLSearchParams(searchParams);
              next.set("lat", String(lat));
              next.set("lon", String(lon));
              next.set("radius", String(radiusKm));
              const near = nearestTaluka(data.talukas || [], lat, lon);
              const host = near
                ? findDistrictInState(data.districts, near.state, near.district)
                : null;
              if (near?.taluka && host) {
                next.set("state", host.state || near.state || activeState);
                next.set("district", host.district || near.district || "");
                next.set("taluka", near.taluka);
              } else {
                if (activeState) next.set("state", activeState);
                if (district || selectedDistrict.district) {
                  next.set("district", district || selectedDistrict.district || "");
                }
                next.delete("taluka");
              }
              setSearchParams(next);
            }}
          />
        </div>

        <KpiStrip
          items={kpis}
          className={cn(drawerOpen ? "lg:left-[364px]" : "lg:left-[68px]", "lg:right-[236px]")}
        />

        <div className="absolute bottom-3 right-3 z-20 flex items-start gap-2 lg:bottom-auto lg:top-3">
          {viewedPin ? (
            <div className="hidden lg:block">
              <DprExportButton
                forSite={viewedPin}
                live={{
                  ndviMean: live.ndviMean,
                  soilMoisture: live.soilMoisture,
                  tempC: live.tempC,
                  weather: agro?.weather?.description || null,
                }}
              />
            </div>
          ) : null}
          <button
            type="button"
            aria-pressed={Boolean(viewedPin)}
            onClick={() => {
              if (viewedPin) {
                unpinSite(siteId(viewedPin));
                setPinNote("Location unpinned.");
                return;
              }
              const next = currentSite();
              if (!next) return;
              const result = pinSite(next);
              setPinNote(result.ok ? "Location pinned." : result.reason);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition",
              viewedPin
                ? cn(glass, "text-navy hover:border-leaf/50")
                : "bg-navy text-white shadow-[0_8px_20px_rgba(20,36,26,0.22)] hover:bg-navy-2"
            )}
          >
            <MapPin className="h-4 w-4" />
            {viewedPin ? "Unpin location" : "Pin location"}
          </button>
        </div>

        <MapDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title="Location"
          triggerLabel={`${selectedTaluka?.taluka || selectedDistrict.district} · ${radiusKm} km`}
        >
          <PanelSection className="pt-1">
            <PlaceSearch
              talukas={data.talukas || []}
              districts={data.districts}
              value={placeLabel}
              onSelect={(hit) => jumpPlace(hit.state, hit.district, hit.taluka)}
            />
            <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-muted">
              <span className="tabular">
                {fmt(center.lat, 4)}° N · {fmt(center.lon, 4)}° E
              </span>
              <button
                type="button"
                className="font-semibold text-leaf hover:text-navy-2"
                aria-expanded={coordsOpen}
                onClick={() => setCoordsOpen((v) => !v)}
              >
                {coordsOpen ? "Hide coordinates" : "Edit coordinates"}
              </button>
            </div>
            {coordsOpen ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input
                  aria-label="Latitude"
                  value={latDraft}
                  inputMode="decimal"
                  placeholder="Latitude"
                  onChange={(e) => setLatDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyCoords()}
                />
                <Input
                  aria-label="Longitude"
                  value={lonDraft}
                  inputMode="decimal"
                  placeholder="Longitude"
                  onChange={(e) => setLonDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyCoords()}
                />
                <Input
                  aria-label="PIN label"
                  value={pinDraft}
                  placeholder="PIN label, e.g. 390001"
                  onChange={(e) => setPinDraft(e.target.value)}
                />
                <Button variant="primary" onClick={applyCoords}>
                  Set PIN
                </Button>
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-muted">Click the map to move the PIN.</p>
            )}
            <label className="mt-3 block">
              <span className="flex items-center justify-between text-xs font-semibold text-navy">
                Radius
                <span className="tabular">{radiusKm} km</span>
              </span>
              <input
                type="range"
                min={15}
                max={300}
                value={radiusKm}
                aria-label="Radius in km"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRadiusKm(v);
                  if (pinnedHere) setRadius(v);
                  const next = new URLSearchParams(searchParams);
                  next.set("radius", String(v));
                  setSearchParams(next, { replace: true });
                }}
                className="mt-2 w-full accent-leaf"
              />
            </label>
            {!selectedTaluka ? (
              <p className="mt-2 text-[11px] text-muted">
                Taluka figures cover Maharashtra, Madhya Pradesh, Uttar Pradesh and Gujarat. This
                district is read at district level.
              </p>
            ) : null}
            {pinNote ? <p className="mt-2 text-[11px] font-medium text-leaf">{pinNote}</p> : null}
          </PanelSection>

          <PanelSection title="Map">
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Basemap">
              {BASEMAP_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={basemap === option.id}
                  onClick={() => setBasemap(option.id)}
                  className={cn(
                    "rounded-lg border px-2 py-1.5 text-xs font-medium transition",
                    basemap === option.id
                      ? "border-leaf/55 bg-mist font-semibold text-navy"
                      : "border-line bg-white text-muted hover:text-navy"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bhuvan}
              onClick={() => setBhuvan((v) => !v)}
              className="mt-2.5 flex w-full items-center justify-between text-[13px] text-navy"
            >
              Bhuvan land use (LULC)
              <span
                className={cn(
                  "relative h-[18px] w-8 rounded-full transition",
                  bhuvan ? "bg-leaf" : "bg-line"
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all",
                    bhuvan ? "left-4" : "left-0.5"
                  )}
                />
              </span>
            </button>
            <details className="mt-2 text-[11px] text-muted">
              <summary className="cursor-pointer select-none font-medium hover:text-navy">
                Earth observation sources
              </summary>
              <ul className="mt-1.5 space-y-1">
                {EARTH_OBS_SOURCES.map((s) => (
                  <li key={s.id}>
                    <span className="font-semibold text-navy">{s.name}</span>
                    {s.status === "wired" || s.status === "basemap" ? " · live" : " · portal"}
                    {s.href ? (
                      <>
                        {" · "}
                        <a className="text-navy-2 hover:underline" href={s.href} target="_blank" rel="noreferrer">
                          open
                        </a>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          </PanelSection>

          <PanelSection
            title={`Talukas in radius · ${catchment.talukas.length}`}
            action={
              <Link
                to={`/scan?state=${encodeURIComponent(selectedDistrict.state || "")}&district=${encodeURIComponent(selectedDistrict.district || "")}`}
                className="text-[11px] font-semibold text-leaf hover:text-navy-2"
              >
                Open optimizer
              </Link>
            }
          >
            <ul className="-mx-2 space-y-0.5" onMouseLeave={() => setHoverKey(null)}>
              {catchment.talukas.slice(0, 40).map((t) => {
                const key = talukaKey(t);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onMouseEnter={() => setHoverKey(key)}
                      onFocus={() => setHoverKey(key)}
                      onClick={() => inspect(key)}
                      className={cn(
                        "grid w-full grid-cols-[1fr_52px_96px] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] transition",
                        key === inspectKey
                          ? "bg-mist ring-1 ring-navy-2/40"
                          : key === hoverKey
                            ? "bg-invest-bg"
                            : "hover:bg-mist/60"
                      )}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-semibold text-navy">
                          <span className="truncate">{t.taluka}</span>
                          {key === pinTalukaKey ? (
                            <span className="rounded bg-navy px-1 text-[9px] font-semibold tracking-wide text-white">
                              PIN
                            </span>
                          ) : null}
                        </span>
                        <span className="block truncate text-[11px] text-muted">{t.district}</span>
                      </span>
                      <span className="whitespace-nowrap text-right text-[11.5px] tabular text-muted">
                        {fmt(t.distanceKm, 1)} km
                      </span>
                      <span className="flex items-center justify-end gap-1.5 text-[11.5px] tabular text-navy">
                        <span
                          className="block h-1.5 rounded-full bg-leaf/80"
                          style={{ width: `${Math.max(3, Math.round(((t.totalSurplusKtpa || 0) / maxSurplus) * 44))}px` }}
                        />
                        {fmt(t.totalSurplusKtpa, 1)}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!catchment.talukas.length ? (
                <li className="px-2 py-4 text-center text-xs text-muted">
                  No talukas in this radius. Widen the radius or move the PIN.
                </li>
              ) : null}
            </ul>
          </PanelSection>

          <PanelSection>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-3 w-3 rounded-full border-[1.5px] border-leaf bg-leaf/50" />
                Taluka surplus (KTPA)
              </span>
              {isPellet ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full border border-white bg-amber-500" />
                    Pellet unit
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-full border border-white bg-red-600" />
                    Closed unit
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rotate-45 border border-white bg-amber-600" />
                    CBG plant
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <i className="h-3 w-3 rounded-full border-2 border-white bg-sky-600/80" />
                    Gas demand
                  </span>
                </>
              )}
              {layers.napier ? (
                <span className="inline-flex items-center gap-1.5">
                  <i className="h-3 w-3 rounded-full border border-teal-800 bg-teal-700/40" />
                  Napier
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 -rotate-45 rounded-[50%_50%_50%_0] bg-red-600" />
                PIN
              </span>
            </div>
          </PanelSection>
        </MapDrawer>

        <MapInspector
          open={Boolean(inspected)}
          onClose={closeInspector}
          eyebrow={inspected && talukaKey(inspected) === pinTalukaKey ? "Taluka · PIN" : "Taluka"}
          title={inspected?.taluka || ""}
          meta={
            inspected ? (
              <>
                {inspected.district}, {inspected.state} ·{" "}
                <span className="tabular">{fmt(inspected.distanceKm, 1)} km</span> from the PIN
              </>
            ) : null
          }
          footer={
            inspected ? (
              <>
                <Button
                  variant="secondary"
                  className="flex-1 rounded-full"
                  aria-pressed={Boolean(inspectedPin)}
                  onClick={() => {
                    if (inspectedPin) {
                      unpinSite(siteId(inspectedPin));
                      setPinNote(`${inspected.taluka} unpinned.`);
                      return;
                    }
                    if (inspected.lat == null || inspected.lon == null) return;
                    const host = findDistrictInState(data.districts, inspected.state, inspected.district);
                    const result = pinSite({
                      state: host?.state || inspected.state || "",
                      district: host?.district || inspected.district || "",
                      taluka: inspected.taluka || undefined,
                      lat: inspected.lat,
                      lon: inspected.lon,
                      radiusKm,
                      label: inspected.taluka || "Taluka",
                      source: "location",
                    });
                    setPinNote(result.ok ? `${inspected.taluka} pinned for compare.` : result.reason);
                  }}
                >
                  {inspectedPin ? "Unpin" : "Pin for compare"}
                </Button>
                <Button
                  variant="primary"
                  className="flex-1 rounded-full bg-navy hover:bg-navy-2"
                  disabled={talukaKey(inspected) === pinTalukaKey}
                  onClick={() => {
                    jumpPlace(inspected.state || "", inspected.district || "", inspected.taluka);
                    closeInspector();
                  }}
                >
                  <MapPin className="h-4 w-4" />
                  Move PIN here
                </Button>
              </>
            ) : null
          }
        >
          {inspected ? (
            <>
              <PanelSection>
                <div className="grid grid-cols-2 gap-2">
                  <StatTile label="Surplus" value={fmt(inspected.totalSurplusKtpa, 1)} unit="KTPA" />
                  <StatTile
                    label="Crop production"
                    value={fmt((inspected.cropProductionT || 0) / 1000, 1)}
                    unit="KTPA"
                  />
                </div>
              </PanelSection>
              <PanelSection title="Largest residue streams · KTPA">
                <div className="space-y-2">
                  {residueStreams(inspected)
                    .slice(0, 5)
                    .map((line, _i, rows) => (
                      <BarRow key={line.label} label={line.label} value={line.ktpa} max={rows[0]?.ktpa || 1} />
                    ))}
                  {!residueStreams(inspected).length ? (
                    <p className="text-xs text-muted">No residue recorded for this taluka.</p>
                  ) : null}
                </div>
              </PanelSection>
              <PanelSection
                title="NDVI at this taluka"
                action={
                  inspectAgro?.ndvi?.length ? (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                        inspectAgro.sample ? "bg-watch-bg text-watch" : "bg-invest-bg text-invest"
                      )}
                    >
                      {inspectAgro.sample ? "Sample readings" : "Agromonitoring"}
                    </span>
                  ) : null
                }
              >
                {inspectAgroLoading ? (
                  <p className="text-xs text-muted">Loading NDVI…</p>
                ) : inspectAgro?.ndvi && inspectAgro.ndvi.length > 1 ? (
                  <NdviSpark points={inspectAgro.ndvi} />
                ) : (
                  <p className="text-xs text-muted">No NDVI readings for this point.</p>
                )}
              </PanelSection>
            </>
          ) : null}
        </MapInspector>
      </MapStage>

      {section === "feedstock" ? (
      <Fold title={`Feedstock · ${center.label}`} defaultOpen>
        <p className="text-xs text-muted">
          {selectedTaluka?.taluka ? `${selectedTaluka.taluka}, ` : ""}
          {selectedDistrict.district}, {selectedDistrict.state} · {radiusKm} km · {catchment.summary}
        </p>
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat
              label="Coordinates"
              value={`${fmt(center.lat, 4)}, ${fmt(center.lon, 4)}`}
              hint={pinDraft.trim() ? `PIN ${pinDraft.trim()}` : "Map or Set PIN"}
            />
            <Stat
              label="Biomass in radius"
              value={`${fmt(catchment.totalSurplusKtpa, 0)} KTPA`}
              hint={`${catchment.talukas.length} talukas`}
            />
            <Stat
              label="Top crop"
              value={catchment.topCrop?.label || "—"}
              hint={
                catchment.topCrop
                  ? `${fmt(catchment.topCrop.ktpa, 0)} KTPA · ${fmt(catchment.topCrop.share * 100, 0)}%`
                  : "No crop residue in radius"
              }
            />
            <Stat label="Field crop residue" value={`${fmt(catchment.fieldCropKtpa, 0)} KTPA`} hint="Rice, wheat, maize, cotton" />
            <Stat label="Cane residue" value={`${fmt(catchment.caneKtpa, 0)} KTPA`} />
            <Stat label="Districts touched" value={String(catchment.districtsHit.length)} />
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Crop residue in surplus
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {catchment.crops.map((c) => (
                <div key={c.id} className="rounded-xl border border-line/70 bg-white/55 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-navy">{c.label}</div>
                    <div className="tabular text-sm font-semibold text-navy">
                      {fmt(c.ktpa, 1)} KTPA
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
                    <div
                      className="h-full rounded-full bg-leaf"
                      style={{ width: `${Math.min(100, Math.max(0, c.share * 100))}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    {fmt(c.share * 100, 0)}% of catchment surplus
                    {catchment.topCrop?.id === c.id && c.ktpa > 0 ? " · leading crop" : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Other biomass
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Field crop residue" value={`${fmt(catchment.fieldCropKtpa, 0)} KTPA`} hint="Rice + wheat + maize + cotton" />
              <Stat label="Cane residue" value={`${fmt(catchment.caneKtpa, 0)} KTPA`} />
              <Stat label="Sawdust" value={`${fmt(catchment.sawdustKtpa, 1)} KTPA`} hint={`${catchment.sawmills.length} sawmills nearby`} />
              <Stat label="Bagasse" value={`${fmt(catchment.bagasseKtpa, 1)} KTPA`} hint={`${catchment.mills.length} sugar mills`} />
              <Stat label="MSW / OFMSW" value={`${fmt(catchment.mswKtpa, 1)} KTPA`} />
              <Stat label="Soybean residue" value={`${fmt(catchment.soybeanKtpa, 1)} KTPA`} />
              <Stat label="Napier / energy crop" value={`${fmt(catchment.napierKtpa, 1)} KTPA`} />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {catchment.checks.filter((c) => c.id === "biomass" || c.id === "field" || c.id === "cane" || c.id === "industrial").map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
                  c.pass ? "border-invest/30 bg-invest-bg/40" : "border-line bg-canvas"
                )}
              >
                <div>
                  <div className="font-medium text-navy">{c.label}</div>
                  <div className="text-[11px] text-muted">Need {c.cutoff}</div>
                </div>
                <div className="tabular text-xs font-semibold">{c.value}</div>
              </div>
            ))}
          </div>
        </div>
      </Fold>
      ) : null}

      {section === "demand" ? (
        <div className="grid gap-4">
          <Fold title="Demand" defaultOpen>
            <p className="text-xs text-muted">
              {selectedTaluka?.taluka ? `${selectedTaluka.taluka}, ` : ""}
              {selectedDistrict.district}, {selectedDistrict.state} · {radiusKm} km · {catchment.districtsHit.length} districts touched.
              Gas demand, pipeline, and GA figures are recorded for the host district.
            </p>
            {isPellet ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Industrial biomass" value={`${fmt(catchment.industrialKtpa, 0)} KTPA`} hint="Sawdust, bagasse, MSW, and soybean" />
                <Stat label="Sawdust" value={`${fmt(catchment.sawdustKtpa, 1)} KTPA`} hint={`${catchment.sawmills.length} sawmills`} />
                <Stat label="Bagasse" value={`${fmt(catchment.bagasseKtpa, 1)} KTPA`} hint={`${catchment.mills.length} sugar mills`} />
                <Stat label="MSW / OFMSW" value={`${fmt(catchment.mswKtpa, 1)} KTPA`} />
                <Stat label="Soybean residue" value={`${fmt(catchment.soybeanKtpa, 1)} KTPA`} />
                <Stat
                  label="Host district sawdust"
                  value={selectedDistrict.sawdustKtpa != null ? `${fmt(selectedDistrict.sawdustKtpa, 1)} KTPA` : "—"}
                />
                <Stat
                  label="Host district bagasse"
                  value={selectedDistrict.bagasseKtpa != null ? `${fmt(selectedDistrict.bagasseKtpa, 1)} KTPA` : "—"}
                />
                <Stat
                  label="Host district MSW"
                  value={selectedDistrict.mswKtpa != null ? `${fmt(selectedDistrict.mswKtpa, 1)} KTPA` : "—"}
                />
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Host gas demand" value={`${fmt(selectedDistrict.currentDemandTpd, 1)} TPD`} hint="Current district demand" />
                <Stat label="Host demand in 5 years" value={`${fmt(selectedDistrict.futureDemandTpd, 1)} TPD`} />
                <Stat
                  label="Demand in touched districts"
                  value={`${fmt(catchment.districtsHit.reduce((sum, row) => sum + (row.currentDemandTpd || 0), 0), 1)} TPD`}
                  hint={`${fmt(catchment.districtsHit.reduce((sum, row) => sum + (row.futureDemandTpd || 0), 0), 1)} TPD in 5 years`}
                />
                <Stat label="Net CBG potential" value={`${fmt(selectedDistrict.netTpdCbg, 1)} TPD`} hint="Host district" />
                <Stat label="CNG stations" value={fmt(selectedDistrict.cngStations, 0)} hint={`${fmt(selectedDistrict.est5yCngStations, 0)} estimated in 5 years`} />
                <Stat label="PNG households" value={fmt(selectedDistrict.pngHh, 0)} hint={`${fmt(selectedDistrict.est5yPngHh, 0)} estimated in 5 years`} />
                <Stat label="Feedstock used" value={`${fmt(selectedDistrict.feedstockUsedTpd, 1)} TPD`} hint="Host district" />
                <Stat
                  label="Demand gate"
                  value={selectedDistrict.flagDemand == null ? "—" : selectedDistrict.flagDemand ? "Pass" : "Below gate"}
                  hint={`Need ≥ ${params.netCbgDemandTpd} TPD`}
                />
              </div>
            )}
          </Fold>

          <Fold title="Pipeline and offtake route" defaultOpen>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Pipeline" value={selectedDistrict.pipelineName || "—"} hint={selectedDistrict.pipelineType || "Host district"} />
              <Stat label="Distance" value={catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "—"} hint={catchment.pipelineOk ? "Within reach" : "Outside the cascade distance"} />
              <Stat label="Pipeline capacity" value={selectedDistrict.pipelineMmscmd != null ? `${fmt(selectedDistrict.pipelineMmscmd, 2)} MMSCMD` : "—"} />
              <Stat label="Large city" value={selectedDistrict.flagLargeCity == null ? "—" : selectedDistrict.flagLargeCity ? "Yes" : "No"} />
            </div>
          </Fold>

          {!isPellet && gasCatchment ? (
            <Fold title="Gas demand by GA" defaultOpen>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Addressable now" value={`${fmt(gasCatchment.addressableNow, 1)} TPD`} hint="Home GA plus nearby GAs" />
                <Stat label="Addressable in 5 years" value={`${fmt(gasCatchment.addressable5y, 1)} TPD`} />
                <Stat label="Home GA demand" value={`${fmt(gasCatchment.homeDemandNow, 1)} TPD`} hint={`${gasCatchment.home.length} home GA`} />
                <Stat label="Nearby GA demand" value={`${fmt(gasCatchment.nearbyDemandNow, 1)} TPD`} hint={`${gasCatchment.nearby.length} nearby GA`} />
              </div>
              <div className="overflow-auto rounded-xl border border-line/70">
                <table className="w-full text-left text-sm">
                  <thead className="bg-card text-xs text-muted">
                    <tr className="border-b border-line/70">
                      <th className="px-3 py-2">GA</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">Now</th>
                      <th className="px-3 py-2">5 years</th>
                      <th className="px-3 py-2">CNG</th>
                      <th className="px-3 py-2">PNG households</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...gasCatchment.home, ...gasCatchment.nearby].map((row) => (
                      <tr key={`${row.role}-${row.ga.gaId || row.ga.area}`} className="border-b border-line/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-navy">{row.ga.area || row.ga.gaId}</div>
                          <div className="text-[11px] text-muted">{row.ga.entity || row.matchedOn}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">{row.role}</td>
                        <td className="px-3 py-2 tabular">{fmt(row.ga.currentDemandTpd, 1)} TPD</td>
                        <td className="px-3 py-2 tabular">{fmt(row.ga.futureDemandTpd, 1)} TPD</td>
                        <td className="px-3 py-2 tabular">{fmt(row.ga.cngStations, 0)}</td>
                        <td className="px-3 py-2 tabular">{fmt(row.ga.pngHh, 0)}</td>
                      </tr>
                    ))}
                    {!gasCatchment.home.length && !gasCatchment.nearby.length ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-8 text-center text-muted">No GA matched this district or the districts in radius.</td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </Fold>
          ) : null}

          <Fold title="Districts in this radius" defaultOpen>
            <div className="overflow-auto rounded-xl border border-line/70">
              <table className="w-full text-left text-sm">
                <thead className="bg-card text-xs text-muted">
                  <tr className="border-b border-line/70">
                    <th className="px-3 py-2">District</th>
                    {isPellet ? (
                      <>
                        <th className="px-3 py-2">Sawdust</th>
                        <th className="px-3 py-2">Bagasse</th>
                        <th className="px-3 py-2">MSW</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2">Demand now</th>
                        <th className="px-3 py-2">Demand 5 years</th>
                        <th className="px-3 py-2">CNG</th>
                        <th className="px-3 py-2">PNG households</th>
                      </>
                    )}
                    <th className="px-3 py-2">Pipeline</th>
                  </tr>
                </thead>
                <tbody>
                  {catchment.districtsHit.map((row) => (
                    <tr key={`${row.state}-${row.district}`} className="border-b border-line/50">
                      <td className="px-3 py-2">
                        <div className="font-medium text-navy">{row.district}</div>
                        <div className="text-[11px] text-muted">{row.state}</div>
                      </td>
                      {isPellet ? (
                        <>
                          <td className="px-3 py-2 tabular">{row.sawdustKtpa != null ? `${fmt(row.sawdustKtpa, 1)} KTPA` : "—"}</td>
                          <td className="px-3 py-2 tabular">{row.bagasseKtpa != null ? `${fmt(row.bagasseKtpa, 1)} KTPA` : "—"}</td>
                          <td className="px-3 py-2 tabular">{row.mswKtpa != null ? `${fmt(row.mswKtpa, 1)} KTPA` : "—"}</td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2 tabular">{fmt(row.currentDemandTpd, 1)} TPD</td>
                          <td className="px-3 py-2 tabular">{fmt(row.futureDemandTpd, 1)} TPD</td>
                          <td className="px-3 py-2 tabular">{fmt(row.cngStations, 0)}</td>
                          <td className="px-3 py-2 tabular">{fmt(row.pngHh, 0)}</td>
                        </>
                      )}
                      <td className="px-3 py-2 text-xs">
                        {row.pipelineName || row.pipelineType || "—"}
                        {row.pipelineDistanceKm != null ? ` · ${fmt(row.pipelineDistanceKm, 0)} km` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Fold>
        </div>
      ) : null}

      {section === "cultivation" ? (
      <Fold
        title="Cultivation suitability"
        defaultOpen
      >
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {agro?.ok && !agro.sample && !agroLoading ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-invest-bg px-2 py-0.5 font-semibold text-invest">
              <span className="h-1.5 w-1.5 rounded-full bg-invest" aria-hidden />
              Live
            </span>
          ) : null}
          {agroLoading
            ? "Loading Agromonitoring…"
            : agro?.sample
              ? "Sample cultivation signals"
              : agro?.ok
                ? liveCaption(agro)
                : "Live feed unavailable — using catchment crop and residue data"}
        </p>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Crop production" value={`${fmt(catchment.cropProductionKtpa, 0)} KTPA`} hint={`${catchment.talukas.length} talukas in radius`} />
            <Stat label="Napier / energy crop" value={`${fmt(catchment.napierKtpa, 1)} KTPA`} />
            <Stat label="Top crop" value={catchment.topCrop?.label || "—"} hint={catchment.topCrop ? `${fmt(catchment.topCrop.ktpa, 0)} KTPA residue` : "No crop residue"} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs text-muted">NDVI mean</div>
              <div className="tabular text-lg font-semibold">{fmt(live.ndviMean, 2)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Soil moisture</div>
              <div className="tabular text-lg font-semibold">{fmt(live.soilMoisture, 3)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Temp</div>
              <div className="tabular text-lg font-semibold">
                {live.tempC != null ? `${fmt(live.tempC, 1)} °C` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Weather</div>
              <div className="text-sm font-semibold">{agro?.weather?.description || "—"}</div>
            </div>
          </div>

          <div className="max-h-80 overflow-auto rounded-xl border border-line/70">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2">Taluka</th>
                  <th className="px-3 py-2">Km</th>
                  <th className="px-3 py-2">Crop production</th>
                  <th className="px-3 py-2">Napier</th>
                  <th className="px-3 py-2">Top residue</th>
                </tr>
              </thead>
              <tbody>
                {catchment.talukas.map((taluka) => {
                  const top = dominantCrop(taluka);
                  return (
                    <tr
                      key={`${taluka.state}-${taluka.district}-${taluka.taluka}`}
                      className={cn(
                        "cursor-pointer border-b border-line/50 hover:bg-mist/60",
                        selectedTaluka?.taluka === taluka.taluka &&
                          selectedTaluka?.district === taluka.district &&
                          "bg-mist/80"
                      )}
                      onClick={() =>
                        jumpPlace(taluka.state || "", taluka.district || "", taluka.taluka)
                      }
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-navy">{taluka.taluka}</div>
                        <div className="text-[11px] text-muted">{taluka.district}</div>
                      </td>
                      <td className="px-3 py-2 tabular">{fmt(taluka.distanceKm, 1)}</td>
                      <td className="px-3 py-2 tabular">{fmt((taluka.cropProductionT || 0) / 1000, 1)} KTPA</td>
                      <td className="px-3 py-2 tabular">{fmt((taluka.napierT || 0) / 1000, 1)} KTPA</td>
                      <td className="px-3 py-2 text-xs">{top.label}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Fold>
      ) : null}

      {section === "competition" ? (
      <div className="grid gap-4">
        <Fold title={isPellet ? "Pellet / briquette competitors" : "CBG plant competitors"} defaultOpen>
          <p className="text-xs text-muted">
            {isPellet
              ? `${catchment.pellets.length} inside ${radiusKm} km · ${catchment.closed.length} closed`
              : `${catchment.plants.length} plants in districts touched by this radius (plants are not geocoded)`}
          </p>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2">{isPellet ? "Unit" : "Plant"}</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">{isPellet ? "Km" : "District"}</th>
                  <th className="px-3 py-2">TPD</th>
                </tr>
              </thead>
              <tbody>
                {isPellet
                  ? catchment.pellets.map((p, i) => (
                      <tr key={`${p.company}-${i}`} className="border-b border-line/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-navy">{p.company || "Unit"}</div>
                          <div className="text-[11px] text-muted">
                            {p.taluka || p.place || p.district}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs">{p.status || "—"}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.distanceKm, 1)}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 0)}</td>
                      </tr>
                    ))
                  : catchment.plants.map((p, i) => (
                      <tr key={`${p.projectId || p.plantName}-${i}`} className="border-b border-line/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-navy">{p.plantName || p.entityName || "Plant"}</div>
                          <div className="text-[11px] text-muted">{p.block || p.district}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">{p.status || "—"}</td>
                        <td className="px-3 py-2 text-xs">{p.viaDistrict}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 0)}</td>
                      </tr>
                    ))}
                {!(isPellet ? catchment.pellets.length : catchment.plants.length) && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted">
                      No {isPellet ? "pellet units" : "CBG plants"} in this catchment.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Fold>

        {isPellet ? (
          <Fold title="Closed pellet units" defaultOpen>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-card text-xs text-muted">
                  <tr className="border-b border-line/70">
                    <th className="px-3 py-2">Unit</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Km</th>
                    <th className="px-3 py-2">Place</th>
                  </tr>
                </thead>
                <tbody>
                  {catchment.closed.map((unit, index) => (
                    <tr key={`${unit.name}-${index}`} className="border-b border-line/50">
                      <td className="px-3 py-2 font-medium text-navy">{unit.name || "Closed unit"}</td>
                      <td className="px-3 py-2 text-xs">{unit.status || "Closed"}</td>
                      <td className="px-3 py-2 tabular">{fmt(unit.distanceKm, 1)}</td>
                      <td className="px-3 py-2 text-xs">{unit.taluka || unit.place || unit.district || "—"}</td>
                    </tr>
                  ))}
                  {!catchment.closed.length ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-muted">No closed pellet units in this radius.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Fold>
        ) : null}

        <Fold title="Competition check" defaultOpen>
          <div className="grid gap-2 sm:grid-cols-2">
            {catchment.checks.filter((check) => check.id === "competition").map((check) => (
              <div
                key={check.id}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
                  check.pass ? "border-invest/30 bg-invest-bg/40" : "border-line bg-canvas"
                )}
              >
                <div>
                  <div className="font-medium text-navy">{check.label}</div>
                  <div className="text-[11px] text-muted">Need {check.cutoff}</div>
                </div>
                <div className="tabular text-xs font-semibold">{check.value}</div>
              </div>
            ))}
          </div>
        </Fold>
      </div>
      ) : null}

      {section === "feedstock" ? (
        <Fold title="Mills supplying this catchment" defaultOpen>
          <p className="text-xs text-muted">
            {catchment.mills.length} sugar mills · {catchment.sawmills.length} sawmills in touched districts
          </p>
          <div className="max-h-72 overflow-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2">Facility</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Place</th>
                  <th className="px-3 py-2">Residue</th>
                </tr>
              </thead>
              <tbody>
                {catchment.mills.map((m, i) => (
                  <tr key={`mill-${m.factoryCode || i}`} className="border-b border-line/50">
                    <td className="max-w-[10rem] truncate px-3 py-2 font-medium text-navy" title={m.factory || m.shortName || ""}>
                      {m.factory || m.shortName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">Sugar mill</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {m.taluka || "—"}, {m.district}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular text-xs">
                      {fmt((m.bagasseSurplusT || 0) / 1000, 1)} KTPA bagasse
                    </td>
                  </tr>
                ))}
                {catchment.sawmills.map((s, i) => (
                  <tr key={`saw-${s.sr || i}`} className="border-b border-line/50">
                    <td className="max-w-[10rem] truncate px-3 py-2 font-medium text-navy" title={s.name || ""}>
                      {s.name || "Sawmill"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">Sawmill</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {s.taluka || "—"}, {s.district}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular text-xs">
                      {fmt((s.recoverableSawdustT || s.sawdustGeneratedT || 0) / 1000, 1)} KTPA sawdust
                    </td>
                  </tr>
                ))}
                {!catchment.mills.length && !catchment.sawmills.length && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted">
                      No sugar mills or sawmills mapped in districts touched by this radius.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Fold>
      ) : null}

    </div>
  );
}

function locationKpis({
  section,
  isPellet,
  radiusKm,
  catchment,
  host,
  ndvi,
  soilMoisture,
  sample,
}: {
  section: SuitabilitySection;
  isPellet: boolean;
  radiusKm: number;
  catchment: LocationCatchment;
  host: District;
  ndvi: number | null;
  soilMoisture: number | null;
  sample: boolean;
}): Kpi[] {
  const surplus: Kpi = {
    label: `Surplus · ${radiusKm} km`,
    value: `${fmt(catchment.totalSurplusKtpa, 0)} KTPA`,
  };
  const competitors: Kpi = {
    label: isPellet ? "Pellet units" : "CBG plants",
    value: String(catchment.competitors),
  };
  if (section === "demand") {
    if (isPellet) {
      return [
        { label: "Industrial biomass", value: `${fmt(catchment.industrialKtpa, 0)} KTPA` },
        { label: "Sawdust", value: `${fmt(catchment.sawdustKtpa, 1)} KTPA` },
        { label: "Bagasse", value: `${fmt(catchment.bagasseKtpa, 1)} KTPA` },
        { label: "MSW", value: `${fmt(catchment.mswKtpa, 1)} KTPA` },
      ];
    }
    return [
      { label: "Host gas demand", value: `${fmt(host.currentDemandTpd, 1)} TPD` },
      { label: "In 5 years", value: `${fmt(host.futureDemandTpd, 1)} TPD` },
      { label: "Net CBG potential", value: `${fmt(host.netTpdCbg, 1)} TPD` },
      {
        label: "Pipeline",
        value: catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "—",
      },
    ];
  }
  if (section === "competition") {
    const check = catchment.checks.find((c) => c.id === "competition");
    return [
      competitors,
      ...(isPellet ? [{ label: "Closed units", value: String(catchment.closed.length) }] : []),
      {
        label: "Competition check",
        value: check ? (check.pass ? "Pass" : "Above limit") : "—",
        hint: check ? `need ${check.cutoff}` : undefined,
      },
      surplus,
    ];
  }
  if (section === "cultivation") {
    const tag = sample ? "sample" : undefined;
    return [
      { label: "Crop production", value: `${fmt(catchment.cropProductionKtpa, 0)} KTPA` },
      { label: "Napier", value: `${fmt(catchment.napierKtpa, 1)} KTPA` },
      { label: "NDVI", value: fmt(ndvi, 2), hint: tag },
      { label: "Soil moisture", value: fmt(soilMoisture, 3), hint: tag },
    ];
  }
  return [
    surplus,
    {
      label: "Top crop",
      value: catchment.topCrop?.label || "—",
      hint: catchment.topCrop ? `${fmt(catchment.topCrop.share * 100, 0)}%` : undefined,
    },
    { label: "Talukas", value: String(catchment.talukas.length) },
    competitors,
  ];
}

function NdviSpark({ points }: { points: { dt: string; mean: number }[] }) {
  const rows = points.slice(-8);
  const W = 320;
  const H = 112;
  const L = 30;
  const R = 22;
  const T = 8;
  const B = 24;
  const values = rows.map((p) => p.mean);
  const lo = Math.max(-1, Math.floor((Math.min(...values) - 0.05) * 10) / 10);
  const hi = Math.min(1, Math.ceil((Math.max(...values) + 0.05) * 10) / 10);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, rows.length - 1);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const month = (dt: string) => {
    const d = new Date(dt);
    return Number.isNaN(d.getTime())
      ? dt.slice(0, 7)
      : d.toLocaleString("en-IN", { month: "short", year: "2-digit" });
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={`NDVI ${rows.map((p) => `${month(p.dt)} ${p.mean.toFixed(2)}`).join(", ")}`}
    >
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#c5d6cb" strokeWidth={1} />
          <text x={L - 6} y={y(v) + 3.5} fontSize={10} textAnchor="end" fill="#5c7364">
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      <polyline
        points={rows.map((p, i) => `${x(i)},${y(p.mean)}`).join(" ")}
        fill="none"
        stroke="#3d7a55"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      {rows.map((p, i) => (
        <g key={p.dt}>
          <circle cx={x(i)} cy={y(p.mean)} r={3.5} fill="#fff" stroke="#3d7a55" strokeWidth={2} />
          <text x={x(i)} y={H - 6} fontSize={10} textAnchor="middle" fill="#5c7364">
            {month(p.dt)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function districtKey(state: string | null | undefined, district: string | null | undefined) {
  return `${(state || "").trim().toLowerCase()}|${(district || "").trim().toLowerCase().replace(/\s+/g, "")}`;
}

function districtPointMap(districts: District[], talukas: Taluka[]) {
  const buckets = new Map<string, { lat: number; lon: number; n: number }>();
  for (const taluka of talukas) {
    if (taluka.lat == null || taluka.lon == null || !taluka.district) continue;
    const key = districtKey(taluka.state, taluka.district);
    const prev = buckets.get(key) || { lat: 0, lon: 0, n: 0 };
    buckets.set(key, { lat: prev.lat + taluka.lat, lon: prev.lon + taluka.lon, n: prev.n + 1 });
  }
  const points = new Map<string, { lat: number; lon: number }>();
  for (const district of districts) {
    if (!district.district) continue;
    const key = districtKey(district.state, district.district);
    if (district.lat != null && district.lon != null) {
      points.set(key, { lat: district.lat, lon: district.lon });
      continue;
    }
    const bucket = buckets.get(key);
    if (bucket?.n) points.set(key, { lat: bucket.lat / bucket.n, lon: bucket.lon / bucket.n });
  }
  return points;
}
