/**
 * Location Scanner — taluka-centred catchment scoring.
 * Mode-aware: CBG vs pellets use different competition & offtake checks.
 */
import type {
  BusinessMode,
  ClosedPlant,
  ControlParams,
  District,
  PelletUnit,
  Plant,
  Taluka,
} from "./types";
import { matchesState, normalizeStateName } from "./types";
import { haversineKm } from "./utils";
import { fmt } from "./utils";

export type BiomassKind =
  | "any"
  | "rice"
  | "wheat"
  | "maize"
  | "sugarcane"
  | "cotton"
  | "soybean"
  | "sawdust"
  | "msw";

export type ScanFilters = {
  state: string;
  district: string;
  radiusKm: number;
  biomass: BiomassKind;
  minBiomassKtpa: number;
  requirePipeline: boolean;
  maxPipelineKm: number;
  maxCompetitors: number | null;
  minDemandTpd: number;
  minScore: number;
  mode: BusinessMode;
};

export const DEFAULT_SCAN_FILTERS: ScanFilters = {
  state: "Gujarat",
  district: "",
  radiusKm: 100,
  biomass: "any",
  minBiomassKtpa: 50,
  requirePipeline: false,
  maxPipelineKm: 150,
  maxCompetitors: null,
  minDemandTpd: 0,
  minScore: 0,
  mode: "cbg",
};

/** Map and badge colours for each fit band. */
export const SCAN_FIT_COLORS = { high: "#2f6b4f", med: "#b5a34a", low: "#94a3b8" } as const;

export type ScanCheck = {
  id: string;
  label: string;
  pass: boolean;
  value: string;
  cutoff: string;
};

export type TalukaSuggestion = {
  id: string;
  taluka: Taluka;
  district: District | null;
  score: number;
  band: "high" | "med" | "low";
  /** Surplus of selected biomass type inside radius (KTPA) */
  biomassInRadiusKtpa: number;
  totalSurplusInRadiusKtpa: number;
  talukasInRadius: number;
  plantsInRadius: number;
  pelletsInRadius: number;
  closedInRadius: number;
  /** Competitors counted for the active mode */
  competitorsInRadius: number;
  pipelineKm: number | null;
  pipelineOk: boolean;
  demandTpd: number;
  checks: ScanCheck[];
  summary: string;
};

function biomassTons(t: Taluka, kind: BiomassKind): number {
  switch (kind) {
    case "rice":
      return t.riceT || 0;
    case "wheat":
      return t.wheatT || 0;
    case "maize":
      return t.maizeT || 0;
    case "sugarcane":
      return t.sugarcaneT || 0;
    case "cotton":
      return t.cottonT || 0;
    case "soybean":
      return t.soybeanT || 0;
    case "sawdust":
      return t.sawdustT || 0;
    case "msw":
      return t.mswT || 0;
    case "any":
    default:
      return t.totalSurplusT || 0;
  }
}

function fieldStrawTons(t: Taluka) {
  return (t.riceT || 0) + (t.wheatT || 0) + (t.maizeT || 0) + (t.cottonT || 0);
}

function findDistrict(districts: District[], state: string | null, district: string | null) {
  return (
    districts.find(
      (d) =>
        matchesState(d.state, state) &&
        (d.district || "").toLowerCase().replace(/\s+/g, " ") ===
          (district || "").toLowerCase().replace(/\s+/g, " ")
    ) ||
    districts.find(
      (d) =>
        matchesState(d.state, state) &&
        (d.district || "").toLowerCase().includes((district || "").toLowerCase().slice(0, 6))
    ) ||
    null
  );
}

function bandOf(score: number): "high" | "med" | "low" {
  if (score >= 70) return "high";
  if (score >= 45) return "med";
  return "low";
}

export function suggestTalukaLocations(
  talukas: Taluka[],
  districts: District[],
  plants: Plant[],
  pellets: PelletUnit[],
  closed: ClosedPlant[],
  filters: ScanFilters,
  _params?: ControlParams
): TalukaSuggestion[] {
  void _params;
  const stateNorm = normalizeStateName(filters.state);
  const pool = talukas.filter((t) => {
    if (!t.lat || !t.lon) return false;
    if (stateNorm && normalizeStateName(t.state) !== stateNorm) return false;
    if (filters.district && (t.district || "").toLowerCase() !== filters.district.toLowerCase()) {
      return false;
    }
    return true;
  });

  // Nearby search pool: same state + neighbours (all geocoded talukas in dataset for border catchments)
  const nearbyPool = talukas.filter((t) => t.lat != null && t.lon != null);
  const R = filters.radiusKm;

  const geoPellets = pellets.filter((p) => p.lat != null && p.lon != null);
  const geoClosed = closed.filter((p) => p.lat != null && p.lon != null);
  // CBG plants usually lack lat/lon — count by district of talukas inside the radius
  const plantsByDistrict = new Map<string, number>();
  for (const p of plants) {
    if (!p.district) continue;
    const key = `${normalizeStateName(p.state)}|${(p.district || "").toLowerCase()}`;
    plantsByDistrict.set(key, (plantsByDistrict.get(key) || 0) + 1);
  }

  const rows: TalukaSuggestion[] = [];

  for (const t of pool) {
    const center = { lat: t.lat!, lon: t.lon! };
    let biomassT = 0;
    let totalSurplusT = 0;
    let fieldT = 0;
    let caneT = 0;
    let industrialT = 0;
    let nTalukas = 0;
    const districtsHit = new Set<string>();

    for (const o of nearbyPool) {
      const dKm = haversineKm(center, { lat: o.lat!, lon: o.lon! });
      if (dKm > R) continue;
      nTalukas += 1;
      biomassT += biomassTons(o, filters.biomass);
      totalSurplusT += o.totalSurplusT || 0;
      fieldT += fieldStrawTons(o);
      caneT += o.sugarcaneT || 0;
      industrialT += (o.sawdustT || 0) + (o.mswT || 0) + (o.soybeanT || 0);
      if (o.district) {
        districtsHit.add(`${normalizeStateName(o.state)}|${o.district.toLowerCase()}`);
      }
    }

    const biomassKtpa = biomassT / 1000;
    const totalKtpa = totalSurplusT / 1000;
    const fieldKtpa = fieldT / 1000;
    const caneKtpa = caneT / 1000;
    const industrialKtpa = industrialT / 1000;

    if (biomassKtpa < filters.minBiomassKtpa) continue;

    let plantsIn = 0;
    for (const key of districtsHit) {
      plantsIn += plantsByDistrict.get(key) || 0;
    }

    let pelletsIn = 0;
    for (const p of geoPellets) {
      if (haversineKm(center, { lat: p.lat!, lon: p.lon! }) <= R) pelletsIn += 1;
    }
    let closedIn = 0;
    for (const p of geoClosed) {
      if (haversineKm(center, { lat: p.lat!, lon: p.lon! }) <= R) closedIn += 1;
    }

    const isPellet = filters.mode === "pellet";
    const competitors = isPellet ? pelletsIn : plantsIn;
    if (filters.maxCompetitors != null && competitors > filters.maxCompetitors) continue;

    const district = findDistrict(districts, t.state, t.district);
    const pipelineKm = district?.pipelineDistanceKm ?? null;
    const pipelineOk =
      !!district?.flagNearestPipeline ||
      (pipelineKm != null && pipelineKm <= filters.maxPipelineKm) ||
      /operational|common carrier/i.test(district?.pipelineType || "");

    if (filters.requirePipeline && !pipelineOk) continue;

    const demandTpd = district?.currentDemandTpd ?? 0;
    if (!isPellet && demandTpd < filters.minDemandTpd) continue;

    const checks: ScanCheck[] = [
      {
        id: "biomass",
        label: `Biomass in radius ≥ ${filters.minBiomassKtpa} KTPA`,
        pass: biomassKtpa >= filters.minBiomassKtpa,
        value: `${fmt(biomassKtpa, 0)} KTPA`,
        cutoff: `≥ ${filters.minBiomassKtpa}`,
      },
      {
        id: "field",
        label: "Field crop residue ≥ 100 KTPA",
        pass: fieldKtpa >= 100,
        value: `${fmt(fieldKtpa, 0)} KTPA`,
        cutoff: "≥ 100",
      },
      ...(isPellet
        ? [
            {
              id: "industrial",
              label: "Sawdust / bagasse / MSW ≥ 10 KTPA",
              pass: industrialKtpa >= 10,
              value: `${fmt(industrialKtpa, 0)} KTPA`,
              cutoff: "≥ 10",
            } satisfies ScanCheck,
          ]
        : [
            {
              id: "cane",
              label: "Cane residue ≥ 50 KTPA",
              pass: caneKtpa >= 50,
              value: `${fmt(caneKtpa, 0)} KTPA`,
              cutoff: "≥ 50",
            } satisfies ScanCheck,
          ]),
      {
        id: "pipeline",
        label: "Pipeline within reach",
        pass: pipelineOk,
        value:
          pipelineKm != null
            ? `${fmt(pipelineKm, 0)} km`
            : district?.pipelineName || (pipelineOk ? "Yes" : "No"),
        cutoff: `≤ ${filters.maxPipelineKm} km`,
      },
      ...(isPellet
        ? []
        : [
            {
              id: "demand",
              label: "District gas demand ≥ 3 TPD",
              pass: demandTpd >= 3,
              value: `${fmt(demandTpd, 1)} TPD`,
              cutoff: "≥ 3",
            } satisfies ScanCheck,
          ]),
      {
        id: "competition",
        label: isPellet ? "Pellet competitors ≤ 8" : "CBG plants ≤ 8",
        pass: competitors <= 8,
        value: isPellet
          ? `${pelletsIn} units${closedIn ? ` · ${closedIn} closed` : ""}`
          : `${plantsIn} plants`,
        cutoff: "≤ 8",
      },
    ];

    const passCount = checks.filter((c) => c.pass).length;

    let score = 0;
    const target = Math.max(filters.minBiomassKtpa, 50);
    if (biomassKtpa >= target * 3) score += 40;
    else if (biomassKtpa >= target * 2) score += 32;
    else if (biomassKtpa >= target) score += 22;
    else score += 10;

    if (pipelineKm != null) {
      if (pipelineKm <= 25) score += 20;
      else if (pipelineKm <= 75) score += 15;
      else if (pipelineKm <= filters.maxPipelineKm) score += 8;
    } else if (pipelineOk) score += 12;

    if (!isPellet) {
      if (demandTpd >= 50) score += 15;
      else if (demandTpd >= 10) score += 10;
      else if (demandTpd >= 3) score += 6;
    } else {
      // Pellets: industrial offtake proxies (mills / sawdust)
      if (industrialKtpa >= 50) score += 15;
      else if (industrialKtpa >= 10) score += 10;
      else score += 4;
    }

    if (competitors === 0) score += 15;
    else if (competitors <= 3) score += 12;
    else if (competitors <= 8) score += 7;
    else score += 2;

    score += Math.min(10, passCount);
    if (isPellet && closedIn >= 1) score += 3;
    score = Math.min(100, Math.round(score));

    if (score < filters.minScore) continue;

    const failed = checks.filter((c) => !c.pass).map((c) => c.label);
    const summary =
      failed.length === 0
        ? `Strong fit inside ${R} km`
        : `${passCount}/${checks.length} checks pass · soft on ${failed[0]?.toLowerCase() || "metrics"}`;

    rows.push({
      id: `${t.state}|${t.district}|${t.taluka}`,
      taluka: t,
      district,
      score,
      band: bandOf(score),
      biomassInRadiusKtpa: biomassKtpa,
      totalSurplusInRadiusKtpa: totalKtpa,
      talukasInRadius: nTalukas,
      plantsInRadius: plantsIn,
      pelletsInRadius: pelletsIn,
      closedInRadius: closedIn,
      competitorsInRadius: competitors,
      pipelineKm,
      pipelineOk,
      demandTpd,
      checks,
      summary,
    });
  }

  return rows.sort((a, b) => b.score - a.score || b.biomassInRadiusKtpa - a.biomassInRadiusKtpa);
}

export const BIOMASS_OPTIONS: { id: BiomassKind; label: string }[] = [
  { id: "any", label: "Any surplus" },
  { id: "rice", label: "Rice / paddy straw" },
  { id: "wheat", label: "Wheat straw" },
  { id: "maize", label: "Maize stover" },
  { id: "sugarcane", label: "Sugarcane / cane trash" },
  { id: "cotton", label: "Cotton stalk" },
  { id: "soybean", label: "Soybean" },
  { id: "sawdust", label: "Sawdust" },
  { id: "msw", label: "OFMSW / MSW" },
];
