import { Layers, Satellite, Map as MapIcon } from "lucide-react";
import type { BasemapId } from "../lib/basemaps";
import { EARTH_OBS_SOURCES } from "../lib/earthObs";
import { cn } from "../lib/utils";

type LayerFlags = {
  feedstock: boolean;
  competition: boolean;
  gasDemand: boolean;
  napier: boolean;
  bhuvan: boolean;
};

type Props = {
  basemap: BasemapId;
  onBasemap: (b: BasemapId) => void;
  layers: LayerFlags;
  onLayers: (patch: Partial<LayerFlags>) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
};

/** Floating layer + basemap control — light field-desk chrome. */
export function MapLayerPanel({
  basemap,
  onBasemap,
  layers,
  onLayers,
  open,
  onOpenChange,
}: Props) {
  return (
    <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[min(100%,280px)] flex-col gap-2">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        className="inline-flex items-center gap-2 rounded-xl border border-line/80 bg-card/95 px-3 py-2 text-sm font-semibold text-navy shadow-[0_1px_0_rgba(20,36,26,0.05)] backdrop-blur hover:border-leaf/40"
      >
        <Layers className="h-4 w-4 text-leaf" />
        Map layers
      </button>

      {open && (
        <div className="animate-rise space-y-3 rounded-2xl border border-line/80 bg-card/95 p-3.5 text-sm shadow-[0_8px_30px_rgba(20,36,26,0.08)] backdrop-blur">
          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Basemap
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onBasemap("streets")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition",
                  basemap === "streets"
                    ? "border-leaf/50 bg-mist text-navy"
                    : "border-line text-muted hover:bg-mist/50"
                )}
              >
                <MapIcon className="h-4 w-4" />
                Streets
              </button>
              <button
                type="button"
                onClick={() => onBasemap("satellite")}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition",
                  basemap === "satellite"
                    ? "border-leaf/50 bg-mist text-navy"
                    : "border-line text-muted hover:bg-mist/50"
                )}
              >
                <Satellite className="h-4 w-4" />
                Satellite
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Overlays
            </div>
            <div className="space-y-1.5 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={layers.feedstock}
                  onChange={(e) => onLayers({ feedstock: e.target.checked })}
                />
                Feedstock
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={layers.competition}
                  onChange={(e) => onLayers({ competition: e.target.checked })}
                />
                Competition
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={layers.gasDemand}
                  onChange={(e) => onLayers({ gasDemand: e.target.checked })}
                />
                Gas Demand
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={layers.napier}
                  onChange={(e) => onLayers({ napier: e.target.checked })}
                />
                Napier/Cultivation
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={layers.bhuvan}
                  onChange={(e) => onLayers({ bhuvan: e.target.checked })}
                />
                Bhuvan LULC
              </label>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Earth observation
            </div>
            <ul className="space-y-1.5 text-[11px] text-muted">
              {EARTH_OBS_SOURCES.map((s) => (
                <li key={s.id} className="leading-snug">
                  <span className="font-semibold text-navy">{s.name}</span>
                  {s.status === "wired" || s.status === "basemap" ? (
                    <span className="ml-1 text-leaf">· live</span>
                  ) : (
                    <span className="ml-1">· portal</span>
                  )}
                  {s.href ? (
                    <>
                      {" "}
                      <a
                        className="text-navy-2 underline-offset-2 hover:underline"
                        href={s.href}
                        target="_blank"
                        rel="noreferrer"
                      >
                        open
                      </a>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
