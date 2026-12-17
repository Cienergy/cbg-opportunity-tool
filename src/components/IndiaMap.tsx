import { useEffect, useState } from "react";
import { GeoJSON, MapContainer, TileLayer, useMap } from "react-leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { normalizeStateName } from "../lib/types";

type Props = {
  selectedState?: string | null;
  metricByState?: Record<string, number>;
  onSelectState?: (state: string | null) => void;
  height?: number;
};

function FitIndia() {
  const map = useMap();
  useEffect(() => {
    map.setView([22.5, 82], 4.3);
  }, [map]);
  return null;
}

export function IndiaMap({
  selectedState,
  metricByState = {},
  onSelectState,
  height = 280,
}: Props) {
  const [geo, setGeo] = useState<FeatureCollection | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/india-states.geojson`);
      const json = (await res.json()) as FeatureCollection;
      if (!cancelled) setGeo(json);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const values = Object.values(metricByState);
  const max = values.length ? Math.max(...values) : 100;

  return (
    <div className="overflow-hidden rounded-xl border border-line" style={{ height }}>
      <MapContainer
        center={[22.5, 82]}
        zoom={4.3}
        style={{ height: "100%", width: "100%", background: "#0f172a" }}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          attribution="Tiles &copy; Esri"
        />
        <FitIndia />
        {geo && (
          <GeoJSON
            key={`${selectedState}-${max}`}
            data={geo}
            style={(feature) => {
              const name = String(
                feature?.properties?.st_nm ||
                  feature?.properties?.NAME_1 ||
                  feature?.properties?.name ||
                  ""
              );
              const score = metricByState[name] ?? metricByState[Object.keys(metricByState).find((k) => normalizeStateName(k) === normalizeStateName(name)) || ""] ?? 0;
              const t = max ? score / max : 0;
              const selected = selectedState && normalizeStateName(selectedState) === normalizeStateName(name);
              return {
                fillColor: score
                  ? `rgba(22, 163, 74, ${0.15 + t * 0.7})`
                  : "rgba(148, 163, 184, 0.15)",
                weight: selected ? 2 : 0.6,
                color: selected ? "#38bdf8" : "#334155",
                fillOpacity: 0.85,
              };
            }}
            onEachFeature={(feature: Feature<Geometry>, layer) => {
              const name = String(
                feature.properties?.st_nm ||
                  feature.properties?.NAME_1 ||
                  feature.properties?.name ||
                  ""
              );
              layer.on({
                click: () => onSelectState?.(name),
                mouseover: (e) => {
                  const target = e.target as L.Path;
                  target.setStyle({ weight: 2, color: "#e2e8f0" });
                },
                mouseout: (e) => {
                  const target = e.target as L.Path;
                  const selected = selectedState && normalizeStateName(selectedState) === normalizeStateName(name);
                  target.setStyle({ weight: selected ? 2 : 0.6, color: selected ? "#38bdf8" : "#334155" });
                },
              });
              layer.bindTooltip(name, { sticky: true });
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
