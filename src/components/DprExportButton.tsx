import { useState } from "react";
import { Button } from "./ui";
import { useData } from "../lib/DataContext";
import { renderCatchmentMap } from "../lib/catchmentMap";
import { buildCbgDpr, type DprLive } from "../lib/cbgDpr";
import { buildPelletDpr } from "../lib/pelletDpr";
import { downloadDocx } from "../lib/docxExport";
import { buildLocationCatchment } from "../lib/locationCatchment";
import { useInventory } from "../lib/plantInventory";
import { siteId, useSite, type SelectedSite } from "../lib/SiteContext";
import { findDistrictInState } from "../lib/types";

export function DprExportButton({
  compact = false,
  forSite,
  live,
}: {
  compact?: boolean;
  forSite?: SelectedSite;
  live?: DprLive | null;
}) {
  const { params, mode, awaitDataset } = useData();
  const { site, pins } = useSite();
  const { inventory } = useInventory();
  const [exporting, setExporting] = useState(false);
  const [note, setNote] = useState("");
  const target = forSite || site;
  const pinned = Boolean(target && pins.some((pin) => siteId(pin) === siteId(target)));

  if (!pinned || !target) return null;

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="primary"
        disabled={exporting}
        onClick={() => {
          if (exporting) return;
          setExporting(true);
          setNote("");
          void (async () => {
            try {
              const data = await awaitDataset();
              const district = findDistrictInState(data.districts, target.state, target.district);
              if (!district) {
                setNote("District data is missing for this pin.");
                return;
              }
              const catchment = buildLocationCatchment({
                center: { lat: target.lat, lon: target.lon },
                radiusKm: target.radiusKm,
                talukas: data.talukas || [],
                districts: data.districts,
                plants: data.plants,
                pellets: data.pelletUnits || [],
                closed: data.closedPlants || [],
                mills: data.sugarMills || [],
                sawmills: data.sawmills || [],
                host: district,
                params,
                mode,
              });
              let map = null;
              try {
                map = await renderCatchmentMap({
                  lat: target.lat,
                  lon: target.lon,
                  radiusKm: target.radiusKm,
                  talukas: catchment.talukas.map((taluka) => ({
                    lat: taluka.lat,
                    lon: taluka.lon,
                    label: taluka.taluka || taluka.district || "Taluka",
                    surplusKtpa: (taluka.totalSurplusT || 0) / 1000,
                  })),
                  plants: (mode === "pellet" ? catchment.pellets : catchment.plants).map((plant) => ({
                    lat: "lat" in plant ? plant.lat ?? null : null,
                    lon: "lon" in plant ? plant.lon ?? null : null,
                    label:
                      "company" in plant
                        ? plant.company || "Pellet unit"
                        : plant.plantName || plant.entityName || "CBG plant",
                  })),
                });
              } catch {
                map = null;
              }
              const exported =
                mode === "pellet"
                  ? buildPelletDpr({ data, params, site: target, district, inv: inventory, map })
                  : buildCbgDpr({
                      data,
                      params,
                      site: target,
                      district,
                      pin: target.pin,
                      inv: inventory,
                      live,
                      map,
                    });
              await downloadDocx(exported.filename, exported.blocks);
            } catch (err) {
              setNote(err instanceof Error ? err.message : "DPR export failed.");
            } finally {
              setExporting(false);
            }
          })();
        }}
      >
        {exporting ? "Preparing DPR…" : compact ? "Export DPR" : mode === "pellet" ? "Export pellet DPR" : "Export CBG DPR"}
      </Button>
      {note ? <span className="text-[11px] text-pass">{note}</span> : null}
    </span>
  );
}
