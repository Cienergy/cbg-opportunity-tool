import type {
  BusinessMode,
  ControlParams,
  District,
  GA,
  Plant,
} from "./types";
import { matchesState, normalizeStateName } from "./types";
import type { GasCatchment } from "./gasCatchment";
import { assessCaps, type CapsLevel } from "./caps";
import { fmt } from "./utils";

export type PillarLevel = "high" | "med" | "low";

export type Pillar = {
  id: string;
  label: string;
  level: PillarLevel;
  headline: string;
  detail: string;
  metrics: { label: string; value: string }[];
};

export type Feasibility = {
  score: number;
  /** High / Med / Low band — no Invest language */
  band: CapsLevel;
  summary: string;
  bottleneck: string | null;
  pillars: Pillar[];
};

function levelFrom(scorePart: number): PillarLevel {
  if (scorePart >= 70) return "high";
  if (scorePart >= 45) return "med";
  return "low";
}

function bandFrom(score: number): CapsLevel {
  return levelFrom(score);
}

export function normDistrict(name: string | null | undefined) {
  return (name || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function districtKey(state: string | null | undefined, district: string | null | undefined) {
  return `${normalizeStateName(state)}|${normDistrict(district)}`;
}

export function plantsInDistrict(plants: Plant[], d: District, statuses?: string[]) {
  const target = normDistrict(d.district);
  return plants.filter((p) => {
    if (!matchesState(p.state, d.state)) return false;
    if (statuses?.length && p.status && !statuses.some((s) => p.status?.toLowerCase().includes(s.toLowerCase().slice(0, 8)))) {
      // soft filter: if statuses provided, keep matching; else keep all
      const ok = statuses.some((s) => (p.status || "").toLowerCase() === s.toLowerCase() || (p.status || "").toLowerCase().includes(s.toLowerCase().split(" ")[0]));
      if (!ok) return false;
    }
    const pd = normDistrict(p.district);
    return pd === target || pd.includes(target) || target.includes(pd);
  });
}

function bottleneckOf(pillars: Pillar[]): string | null {
  const weak = pillars.filter((p) => p.level === "low");
  const strong = pillars.filter((p) => p.level === "high");
  if (!weak.length) return null;
  if (strong.length && weak.length) {
    return `${strong.map((p) => p.label).join(" + ")} high, ${weak.map((p) => p.label).join(" + ")} low`;
  }
  return `Low: ${weak.map((p) => p.label).join(", ")}`;
}

function weightedScore(parts: { pts: number; weight: number }[]) {
  const totalW = parts.reduce((s, p) => s + p.weight, 0) || 1;
  return Math.round(parts.reduce((s, p) => s + p.pts * (p.weight / totalW), 0));
}

export function assessDistrictCbg(
  d: District,
  params: ControlParams,
  plants: Plant[] = [],
  catchment?: GasCatchment | null
): Feasibility {
  const statuses = params.cbgStatuses?.length
    ? params.cbgStatuses
    : ["Functional", "Completed", "Under Construction"];
  const localPlants = plantsInDistrict(plants, d);
  const filtered = localPlants.filter((p) =>
    statuses.some((s) => (p.status || "").toLowerCase().includes(s.toLowerCase().split(" ")[0]))
  );
  const functional =
    filtered.filter((p) => /functional|completed/i.test(p.status || "")).length || d.functionalCompleted;
  const under =
    filtered.filter((p) => /under construction/i.test(p.status || "")).length || d.underConstruction;
  const totalPlants = Math.max(d.plantCount, filtered.length || localPlants.length);
  const totalCap =
    filtered.reduce((s, p) => s + (p.capacityTpd || 0), 0) || d.capacityTpd;

  const demandNow = catchment?.addressableNow ?? d.currentDemandTpd;
  const demand5y = catchment?.addressable5y ?? d.futureDemandTpd;
  const w = params.pillarWeightsCbg;

  let demandPts = 0;
  if (demandNow >= params.netCbgDemandTpd * 2) demandPts += 45;
  else if (demandNow >= params.netCbgDemandTpd) demandPts += 32;
  else if (demandNow >= params.netCbgDemandTpd * 0.5) demandPts += 16;
  if (demand5y >= params.netEstDemand5yTpd * 2) demandPts += 35;
  else if (demand5y >= params.netEstDemand5yTpd) demandPts += 25;
  else if (demand5y >= params.netEstDemand5yTpd * 0.5) demandPts += 12;
  if (catchment && catchment.nearby.length > 0) demandPts += 10;
  if (d.cngStations >= 20) demandPts += 10;
  else if (d.cngStations >= 5) demandPts += 5;
  demandPts = Math.min(100, demandPts);

  const surplus = d.agroSurplusKtpa && d.agroSurplusKtpa > 0 ? d.agroSurplusKtpa : d.netSurplusKtpa;
  let bioPts = 0;
  if (surplus >= params.netBiomassSurplusKtpa * 2) bioPts += 70;
  else if (surplus >= params.netBiomassSurplusKtpa) bioPts += 55;
  else if (surplus >= params.netBiomassSurplusKtpa * 0.5) bioPts += 28;
  else if (surplus > 0) bioPts += 12;
  if ((d.riceSurplus || 0) + (d.wheatSurplus || 0) + (d.maizeSurplus || 0) > 0) bioPts += 10;
  if (d.gobardhanEligible === false) bioPts = Math.min(bioPts, 40);
  bioPts = Math.min(100, bioPts);

  let pipePts = 0;
  const dist = d.pipelineDistanceKm;
  if (d.flagNearestPipeline) pipePts += 25;
  if (dist != null) {
    if (dist <= params.pipelineDirectKm) pipePts += 55;
    else if (dist <= params.pipelineCascadeKm) pipePts += 35;
    else if (dist <= params.nearestPipelineKm) pipePts += 15;
    else pipePts += 5;
  } else if (d.pipelineName) {
    pipePts += 25;
  }
  if (d.pipelineMmscmd && d.pipelineMmscmd >= 20) pipePts += 15;
  else if (d.pipelineMmscmd && d.pipelineMmscmd > 0) pipePts += 8;
  pipePts = Math.min(100, pipePts);

  let compPts = 0;
  if (totalPlants === 0) compPts = 88;
  else if (functional === 0 && under <= 2) compPts = 70;
  else if (totalPlants <= 2) compPts = 58;
  else if (totalPlants <= 4) compPts = 40;
  else compPts = 22;
  if (functional === 0 && d.currentDemandTpd >= params.netCbgDemandTpd) compPts = Math.max(compPts, 65);

  const pillars: Pillar[] = [
    {
      id: "demand",
      label: "Demand",
      level: levelFrom(demandPts),
      headline:
        demandPts >= 75
          ? "Strong offtake (incl. nearby GAs)"
          : demandPts >= 45
            ? "Moderate addressable demand"
            : "Thin offtake catchment",
      detail: `${fmt(demandNow, 1)} → ${fmt(demand5y, 1)} TPD`,
      metrics: [
        { label: "Addressable now", value: `${fmt(demandNow, 2)} TPD` },
        { label: "Addressable 5Y", value: `${fmt(demand5y, 2)} TPD` },
        { label: "District only", value: `${fmt(d.currentDemandTpd, 2)} TPD` },
        {
          label: "Growth",
          value: catchment
            ? `${fmt(catchment.growthMultiple, 1)}× · CAGR ${fmt(catchment.cagrPct, 1)}%`
            : `${fmt(d.futureDemandTpd, 1)} TPD @5Y`,
        },
      ],
    },
    {
      id: "biomass",
      label: "Biomass",
      level: levelFrom(bioPts),
      headline:
        bioPts >= 75 ? "Healthy surplus feedstock" : bioPts >= 45 ? "Adequate surplus" : "Feedstock constrained",
      detail: `${fmt(surplus, 0)} KTPA surplus`,
      metrics: [
        { label: "Net surplus", value: `${fmt(surplus, 1)} KTPA` },
        { label: "Agro (Location)", value: `${fmt(d.agroSurplusKtpa, 1)} KTPA` },
        { label: "Rice / Wheat / Maize", value: `${fmt(d.riceSurplus, 1)} / ${fmt(d.wheatSurplus, 1)} / ${fmt(d.maizeSurplus, 1)}` },
        { label: "MSW share", value: d.mswShare != null ? `${fmt(d.mswShare * 100, 0)}%` : "—" },
      ],
    },
    {
      id: "pipeline",
      label: "Pipeline",
      level: levelFrom(pipePts),
      headline:
        pipePts >= 75
          ? "Direct injection range"
          : pipePts >= 45
            ? "Cascade / reachable pipeline"
            : "Weak pipeline access",
      detail: d.pipelineName ? `${d.pipelineName} · ${fmt(dist, 0)} km` : "No pipeline linked",
      metrics: [
        { label: "Pipeline", value: d.pipelineName || "Not linked" },
        { label: "Distance", value: dist != null ? `${fmt(dist, 1)} km` : "—" },
        {
          label: "Tier",
          value:
            dist == null
              ? "—"
              : dist <= params.pipelineDirectKm
                ? "Direct ≤75 km"
                : dist <= params.pipelineCascadeKm
                  ? "Cascade"
                  : "Far",
        },
        { label: "Capacity", value: d.pipelineMmscmd != null ? `${fmt(d.pipelineMmscmd, 1)} MMSCMD` : "—" },
      ],
    },
    {
      id: "competition",
      label: "Competition",
      level: levelFrom(compPts),
      headline:
        totalPlants === 0
          ? "Open district — no CBG plants"
          : functional === 0
            ? "No live plants yet"
            : `${functional} live plant${functional === 1 ? "" : "s"} already in`,
      detail: `${totalPlants} plants · ${fmt(totalCap, 0)} TPD`,
      metrics: [
        { label: "Total plants", value: String(totalPlants) },
        { label: "Functional / completed", value: String(functional) },
        { label: "Under construction", value: String(under) },
        { label: "Sugar mills", value: String(d.sugarMillCount ?? 0) },
      ],
    },
  ];

  const score = weightedScore([
    { pts: demandPts, weight: w.demand },
    { pts: bioPts, weight: w.biomass },
    { pts: pipePts, weight: w.pipeline },
    { pts: compPts, weight: w.competition },
  ]);
  const band = bandFrom(score);
  const bottleneck = bottleneckOf(pillars);
  const summary =
    band === "high"
      ? "Demand, feedstock and offtake look aligned."
      : band === "med"
        ? bottleneck
          ? `Mixed — ${bottleneck}.`
          : "Mixed — size and feedstock need diligence."
        : "Weak on current thresholds.";

  return { score, band, summary, bottleneck, pillars };
}

export function assessDistrictPellet(d: District, params: ControlParams): Feasibility {
  const w = params.pillarWeightsPellet;
  const surplus =
    (d.agroSurplusKtpa || 0) +
    (d.sawdustKtpa || 0) * (params.sawdustCollectionPct / 100) +
    (d.bagasseKtpa || 0);
  const mills = d.sugarMillCount || 0;
  const pellets = d.pelletUnitCount || 0;
  const closed = d.closedPlantCount || 0;
  const saws = d.sawmillCount || 0;

  let offtakePts = 0;
  if (mills >= 3) offtakePts += 50;
  else if (mills >= 1) offtakePts += 35;
  if ((d.pelletCapacityTpd || 0) >= 60) offtakePts += 20; // industrial cluster signal
  if (d.hasLocationCoverage) offtakePts += 15;
  if ((d.cngStations || 0) >= 10) offtakePts += 10;
  offtakePts = Math.min(100, offtakePts);

  let surplusPts = 0;
  const minSurplus = params.netBiomassSurplusKtpa;
  if (surplus >= minSurplus * 2) surplusPts += 70;
  else if (surplus >= minSurplus) surplusPts += 55;
  else if (surplus >= minSurplus * 0.5) surplusPts += 28;
  else if (surplus > 0) surplusPts += 12;
  if ((d.sawdustKtpa || 0) > 0) surplusPts += 15;
  if ((d.bagasseKtpa || 0) > 0) surplusPts += 10;
  surplusPts = Math.min(100, surplusPts);

  let compPts = 0;
  if (pellets === 0) compPts = 70;
  else if (pellets <= 2) compPts = 55;
  else if (pellets <= 5) compPts = 40;
  else compPts = 22;
  if (closed >= 2) compPts += 20; // brownfield / distressed opportunity signal
  else if (closed === 1) compPts += 10;
  compPts = Math.min(100, compPts);

  let logisticsPts = 40;
  if (saws >= 5 || mills >= 1) logisticsPts += 25;
  if (d.pipelineDistanceKm != null && d.pipelineDistanceKm <= params.pipelineCascadeKm) logisticsPts += 15;
  if (d.hasLocationCoverage) logisticsPts += 15;
  logisticsPts = Math.min(100, logisticsPts);

  const pillars: Pillar[] = [
    {
      id: "offtake",
      label: "Industrial offtake",
      level: levelFrom(offtakePts),
      headline:
        offtakePts >= 75
          ? "Strong mill / industrial anchors"
          : offtakePts >= 45
            ? "Some industrial proximity"
            : "Thin industrial offtake",
      detail: `${mills} sugar mills · ${saws} sawmills`,
      metrics: [
        { label: "Sugar mills", value: String(mills) },
        { label: "Sawmills", value: String(saws) },
        { label: "Bagasse", value: `${fmt(d.bagasseKtpa, 1)} KTPA` },
        { label: "Coverage", value: d.hasLocationCoverage ? "Location Analysis" : "Limited" },
      ],
    },
    {
      id: "surplus",
      label: "Dry surplus",
      level: levelFrom(surplusPts),
      headline:
        surplusPts >= 75 ? "Healthy dry agro + industrial surplus" : surplusPts >= 45 ? "Adequate surplus" : "Feedstock tight",
      detail: `${fmt(surplus, 0)} KTPA combined`,
      metrics: [
        { label: "Agro surplus", value: `${fmt(d.agroSurplusKtpa, 1)} KTPA` },
        { label: "Sawdust (collectable)", value: `${fmt((d.sawdustKtpa || 0) * (params.sawdustCollectionPct / 100), 1)} KTPA` },
        { label: "Bagasse", value: `${fmt(d.bagasseKtpa, 1)} KTPA` },
        { label: "Collection eff.", value: `${params.sawdustCollectionPct}%` },
      ],
    },
    {
      id: "competition",
      label: "Competition",
      level: levelFrom(compPts),
      headline:
        pellets === 0
          ? closed
            ? "Whitespace with closed-plant stress"
            : "Open — no pellet/briquette units"
          : `${pellets} active units · ${closed} closed`,
      detail: `${fmt(d.pelletCapacityTpd, 0)} TPD competitor capacity`,
      metrics: [
        { label: "Active units", value: String(pellets) },
        { label: "Capacity", value: `${fmt(d.pelletCapacityTpd, 0)} TPD` },
        { label: "Closed / distressed", value: String(closed) },
        { label: "Default TPD assumption", value: `${params.competitorDefaultTpd}` },
      ],
    },
    {
      id: "logistics",
      label: "Road logistics",
      level: levelFrom(logisticsPts),
      headline:
        logisticsPts >= 75 ? "Dense collection network" : logisticsPts >= 45 ? "Workable logistics" : "Thin logistics footprint",
      detail: d.hasLocationCoverage ? "Taluka-level Location Analysis" : "Macro-only coverage",
      metrics: [
        { label: "Talukas mapped", value: String(d.talukaCount ?? 0) },
        { label: "Sawmills", value: String(saws) },
        { label: "Pipeline distance", value: d.pipelineDistanceKm != null ? `${fmt(d.pipelineDistanceKm, 0)} km` : "—" },
        { label: "Bhuvan check", value: d.bhuvanBadge || "—" },
      ],
    },
  ];

  const score = weightedScore([
    { pts: offtakePts, weight: w.offtake },
    { pts: surplusPts, weight: w.surplus },
    { pts: compPts, weight: w.competition },
    { pts: logisticsPts, weight: w.logistics },
  ]);
  const band = bandFrom(score);
  const bottleneck = bottleneckOf(pillars);
  const summary =
    band === "high"
      ? "Surplus, anchors and competition look aligned for pellets/briquettes."
      : band === "med"
        ? bottleneck
          ? `Mixed — ${bottleneck}.`
          : "Mixed — needs catchment diligence."
        : "Weak on current pellet thresholds.";

  return { score, band, summary, bottleneck, pillars };
}

export type LiveSignals = {
  ndviMean?: number | null;
  soilMoisture?: number | null;
  tempC?: number | null;
};

/** District scoring is C–A–P–S: Cultivation → Available residue → Competition → Transport */
export function assessDistrict(
  d: District,
  params: ControlParams,
  plants: Plant[] = [],
  _catchment?: GasCatchment | null,
  _mode: BusinessMode = "cbg",
  live?: LiveSignals | null
): Feasibility {
  void _catchment;
  void _mode;
  const caps = assessCaps(d, params, plants, live);
  const pillars: Pillar[] = caps.factors.map((f) => ({
    id: f.id,
    label: `${f.letter} · ${f.label}`,
    level: f.level,
    headline: f.headline,
    detail: f.detail,
    metrics: f.metrics,
  }));
  return {
    score: caps.score,
    band: bandFrom(caps.score),
    summary: caps.summary,
    bottleneck: bottleneckOf(pillars),
    pillars,
  };
}

export function assessGa(g: GA, params: ControlParams): Feasibility {
  const demandNow = g.currentDemandTpd || 0;
  const demand5y = g.futureDemandTpd || 0;
  const w = params.pillarWeightsCbg;

  let demandPts = 0;
  if (demandNow >= params.netCbgDemandTpd * 2) demandPts += 45;
  else if (demandNow >= params.netCbgDemandTpd) demandPts += 32;
  else if (demandNow >= params.netCbgDemandTpd * 0.5) demandPts += 16;
  if (demand5y >= params.netEstDemand5yTpd * 2) demandPts += 35;
  else if (demand5y >= params.netEstDemand5yTpd) demandPts += 25;
  else if (demand5y >= params.netEstDemand5yTpd * 0.5) demandPts += 12;
  if ((g.cngStations || 0) >= 20) demandPts += 10;
  else if ((g.cngStations || 0) >= 5) demandPts += 5;
  demandPts = Math.min(100, demandPts);

  let bioPts = 0;
  if (g.netSurplusKtpa >= params.netBiomassSurplusKtpa * 2) bioPts += 70;
  else if (g.netSurplusKtpa >= params.netBiomassSurplusKtpa) bioPts += 55;
  else if (g.netSurplusKtpa >= params.netBiomassSurplusKtpa * 0.5) bioPts += 28;
  else if (g.netSurplusKtpa > 0) bioPts += 12;
  bioPts = Math.min(100, bioPts);

  let pipePts = 0;
  if (g.flagNearestPipeline) pipePts += 40;
  if (g.pipelineName) pipePts += 25;
  if (g.pipelineMmscmd && g.pipelineMmscmd >= 20) pipePts += 20;
  else if (g.pipelineMmscmd && g.pipelineMmscmd > 0) pipePts += 10;
  if (g.pipelineDistanceKm != null && g.pipelineDistanceKm > 0) pipePts += 10;
  pipePts = Math.min(100, pipePts);

  const total = g.plantCount || 0;
  let compPts = 0;
  if (total === 0) compPts = 88;
  else if ((g.functionalCompleted || 0) === 0 && total <= 2) compPts = 70;
  else if (total <= 2) compPts = 55;
  else if (total <= 4) compPts = 40;
  else compPts = 22;

  const growth = demandNow > 0 ? demand5y / demandNow : demand5y > 0 ? 2 : 1;
  const pillars: Pillar[] = [
    {
      id: "demand",
      label: "Demand",
      level: levelFrom(demandPts),
      headline: demandPts >= 75 ? "Strong GA offtake" : demandPts >= 45 ? "Moderate GA demand" : "Thin GA demand",
      detail: `${fmt(demandNow, 1)} → ${fmt(demand5y, 1)} TPD · ${fmt(growth, 1)}×`,
      metrics: [
        { label: "Current demand", value: `${fmt(demandNow, 2)} TPD` },
        { label: "5Y demand", value: `${fmt(demand5y, 2)} TPD` },
        { label: "CNG stations", value: fmt(g.cngStations, 0) },
        { label: "PNG households", value: fmt(g.pngHh, 0) },
      ],
    },
    {
      id: "biomass",
      label: "Biomass",
      level: levelFrom(bioPts),
      headline: bioPts >= 75 ? "Healthy surplus in GA" : bioPts >= 45 ? "Adequate surplus" : "Feedstock tight",
      detail: `${fmt(g.netSurplusKtpa, 0)} KTPA surplus`,
      metrics: [
        { label: "Net surplus", value: `${fmt(g.netSurplusKtpa, 1)} KTPA` },
        { label: "Gross surplus", value: `${fmt(g.grossSurplusKtpa, 1)} KTPA` },
        { label: "Feedstock used", value: `${fmt(g.feedstockUsedTpd, 1)} TPD` },
        { label: "Gov support", value: g.govSupport || "—" },
      ],
    },
    {
      id: "pipeline",
      label: "Pipeline",
      level: levelFrom(pipePts),
      headline: pipePts >= 75 ? "Pipeline-backed GA" : pipePts >= 45 ? "Partial infra link" : "Weak pipeline story",
      detail: g.pipelineName ? `${g.pipelineName}` : "No pipeline linked",
      metrics: [
        { label: "Pipeline", value: g.pipelineName || "—" },
        { label: "Type", value: g.pipelineType || "—" },
        { label: "Distance / length", value: fmt(g.pipelineDistanceKm, 0) },
        { label: "Capacity", value: g.pipelineMmscmd != null ? `${fmt(g.pipelineMmscmd, 1)} MMSCMD` : "—" },
      ],
    },
    {
      id: "competition",
      label: "Competition",
      level: levelFrom(compPts),
      headline: total === 0 ? "White-space GA" : `${g.functionalCompleted || 0} live · ${total} total plants`,
      detail: `${fmt(g.capacityTpd, 0)} TPD capacity`,
      metrics: [
        { label: "Plants", value: String(total) },
        { label: "Functional", value: String(g.functionalCompleted || 0) },
        { label: "Under construction", value: String(g.underConstruction || 0) },
        { label: "Capacity", value: `${fmt(g.capacityTpd, 1)} TPD` },
      ],
    },
  ];

  const score = weightedScore([
    { pts: demandPts, weight: w.demand },
    { pts: bioPts, weight: w.biomass },
    { pts: pipePts, weight: w.pipeline },
    { pts: compPts, weight: w.competition },
  ]);
  const band = bandFrom(score);
  const bottleneck = bottleneckOf(pillars);
  return {
    score,
    band,
    bottleneck,
    summary:
      band === "high"
        ? "Demand, biomass and infra look aligned."
        : band === "med"
          ? bottleneck
            ? `Mixed — ${bottleneck}.`
            : "Mixed — plant size needs diligence."
          : "Weak on current thresholds.",
    pillars,
  };
}

export function rankDistricts(
  districts: District[],
  params: ControlParams,
  plants: Plant[],
  mode: BusinessMode = "cbg"
) {
  return districts
    .map((d) => ({ d, feasibility: assessDistrict(d, params, plants, null, mode) }))
    .sort((a, b) => b.feasibility.score - a.feasibility.score);
}

export function rankGas(gas: GA[], params: ControlParams) {
  return gas
    .map((g) => ({ g, feasibility: assessGa(g, params) }))
    .sort((a, b) => b.feasibility.score - a.feasibility.score);
}

export function scoreMaPlant(plant: Plant, district: District | undefined, p: ControlParams) {
  const statuses = p.cbgStatuses?.length ? p.cbgStatuses : ["Functional", "Completed", "Under Construction"];
  if (!plant.status || !statuses.some((s) => (plant.status || "").toLowerCase().includes(s.toLowerCase().split(" ")[0]))) {
    return { score: -1, reasons: ["Status filtered out"] };
  }
  const cap = plant.capacityTpd ?? 0;
  let score = 0;
  const reasons: string[] = [];
  if (/functional/i.test(plant.status || "")) {
    score += 30;
    reasons.push("Functional");
  } else if (/completed/i.test(plant.status || "")) {
    score += 25;
    reasons.push("Completed");
  } else if (/under construction/i.test(plant.status || "")) {
    score += 15;
    reasons.push("Under construction");
  }
  score += Math.min(25, cap);
  reasons.push(`Capacity ${cap} TPD`);
  if (district) {
    if (district.currentDemandTpd >= p.netCbgDemandTpd) {
      score += 15;
      reasons.push("Strong local demand");
    }
    if ((district.agroSurplusKtpa || district.netSurplusKtpa) >= p.netBiomassSurplusKtpa) {
      score += 15;
      reasons.push("Strong biomass");
    }
    if (district.flagNearestPipeline) {
      score += 10;
      reasons.push("Near pipeline");
    }
    if (district.plantCount <= 2) {
      score += 10;
      reasons.push("Low competition");
    }
  }
  return { score, reasons };
}

export { fmt };
