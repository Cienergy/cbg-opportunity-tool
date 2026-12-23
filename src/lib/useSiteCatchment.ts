import { useMemo } from "react";
import { useData } from "./DataContext";
import { buildLocationCatchment } from "./locationCatchment";
import { catchmentFeedPool } from "./districtFeed";
import { useInventory } from "./plantInventory";
import { useSite } from "./SiteContext";
import { findDistrictInState } from "./types";

/** Catchment and feed pool for the shared selected location. */
export function useSiteCatchment() {
  const { data, params, mode } = useData();
  const { site } = useSite();
  const { inventory } = useInventory();

  const district = useMemo(() => {
    if (!data || !site) return null;
    return findDistrictInState(data.districts, site.state, site.district);
  }, [data, site]);

  const catchment = useMemo(() => {
    if (!data || !site || !district) return null;
    return buildLocationCatchment({
      center: { lat: site.lat, lon: site.lon },
      radiusKm: site.radiusKm,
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
  }, [data, site, district, params, mode]);

  const pool = useMemo(
    () => (catchment ? catchmentFeedPool(catchment, inventory) : []),
    [catchment, inventory]
  );

  return { site, district, catchment, pool };
}
