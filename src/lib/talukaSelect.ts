import { findDistrictInState, matchesState, type District, type Taluka } from "./types";
import { haversineKm } from "./utils";

export function sameDistrict(
  districts: District[],
  state: string | null | undefined,
  left: string | null | undefined,
  right: string | null | undefined
) {
  const a = findDistrictInState(districts, state, left);
  const b = findDistrictInState(districts, state, right);
  if (a && b) return a.district === b.district && matchesState(a.state, b.state);
  return (left || "").trim().toLowerCase() === (right || "").trim().toLowerCase();
}

export function talukasForDistrict(
  talukas: Taluka[],
  districts: District[],
  state: string | null | undefined,
  district: string | null | undefined
) {
  if (!state || !district) return [] as Taluka[];
  return talukas
    .filter(
      (taluka) =>
        matchesState(taluka.state, state) &&
        sameDistrict(districts, state, taluka.district, district) &&
        taluka.taluka
    )
    .sort((a, b) => (a.taluka || "").localeCompare(b.taluka || ""));
}

export function findTaluka(
  talukas: Taluka[],
  districts: District[],
  state: string | null | undefined,
  district: string | null | undefined,
  taluka: string | null | undefined
) {
  if (!taluka) return null;
  const pool = talukasForDistrict(talukas, districts, state, district);
  const wanted = taluka.trim().toLowerCase();
  return pool.find((row) => (row.taluka || "").trim().toLowerCase() === wanted) || null;
}

export function defaultTaluka(
  talukas: Taluka[],
  districts: District[],
  host: District | null
) {
  if (!host) return null;
  const pool = talukasForDistrict(talukas, districts, host.state, host.district);
  if (!pool.length) return null;
  const named = pool.find(
    (row) => (row.taluka || "").trim().toLowerCase() === (host.district || "").trim().toLowerCase()
  );
  if (named) return named;
  if (host.lat == null || host.lon == null) return pool[0];
  return [...pool].sort((a, b) => {
    const da =
      a.lat != null && a.lon != null
        ? haversineKm({ lat: host.lat!, lon: host.lon! }, { lat: a.lat, lon: a.lon })
        : Number.POSITIVE_INFINITY;
    const db =
      b.lat != null && b.lon != null
        ? haversineKm({ lat: host.lat!, lon: host.lon! }, { lat: b.lat, lon: b.lon })
        : Number.POSITIVE_INFINITY;
    return da - db;
  })[0];
}

export function nearestTaluka(
  talukas: Taluka[],
  lat: number,
  lon: number,
  maxKm = 40
) {
  let best: Taluka | null = null;
  let bestKm = maxKm;
  for (const taluka of talukas) {
    if (taluka.lat == null || taluka.lon == null) continue;
    const km = haversineKm({ lat, lon }, { lat: taluka.lat, lon: taluka.lon });
    if (km <= bestKm) {
      best = taluka;
      bestKm = km;
    }
  }
  return best;
}

/** Stable id for one taluka across the map, lists and the detail panel. */
export function talukaKey(t: Pick<Taluka, "state" | "district" | "taluka">) {
  return `${t.state || ""}|${t.district || ""}|${t.taluka || ""}`;
}
