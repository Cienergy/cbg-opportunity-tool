import type { BusinessMode, ControlParams, District, Plant } from "./types";
import { plantsInDistrict } from "./feasibility";
import { fmt } from "./utils";

export type CapsFactorId = "cultivation" | "available" | "competition" | "transport";
export type CapsLevel = "high" | "med" | "low";

export type CapsFactor = {
  id: CapsFactorId;
  letter: "C" | "A" | "P" | "S";
  label: string;
  level: CapsLevel;
  score: number;
  headline: string;
  detail: string;
  metrics: { label: string; value: string }[];
};

export type CapsAssessment = {
  score: number;
  factors: CapsFactor[];
  summary: string;
};

function levelFrom(score: number): CapsLevel {
  if (score >= 70) return "high";
  if (score >= 45) return "med";
  return "low";
}

/** C–A–P–S: Cultivate → Aggregate → Process → Sell */
export function assessCaps(
  d: District,
  params: ControlParams,
  plants: Plant[] = [],
  live?: {
    ndviMean?: number | null;
    soilMoisture?: number | null;
    tempC?: number | null;
  } | null,
  mode: BusinessMode = "cbg"
): CapsAssessment {
  const local = plantsInDistrict(plants, d);
  const functional =
    local.filter((p) => /functional|completed/i.test(p.status || "")).length || d.functionalCompleted;
  const totalPlants = Math.max(d.plantCount, local.length);
  const pelletUnits = d.pelletUnitCount || 0;
  const closed = d.closedPlantCount || 0;
  const mills = d.sugarMillCount || 0;
  const isPellet = mode === "pellet";

  // —— C: Cultivate (crop production / greenness) ——
  let cPts = 0;
  const cropProdProxy =
    (d.riceSurplus || 0) + (d.wheatSurplus || 0) + (d.maizeSurplus || 0) + (d.agroSurplusKtpa || 0);
  if (cropProdProxy >= params.netBiomassSurplusKtpa * 2) cPts += 40;
  else if (cropProdProxy >= params.netBiomassSurplusKtpa) cPts += 28;
  else if (cropProdProxy > 0) cPts += 14;
  if ((d.talukaCount || 0) >= 5) cPts += 15;
  else if ((d.talukaCount || 0) > 0) cPts += 8;
  if (live?.ndviMean != null) {
    if (live.ndviMean >= 0.55) cPts += 25;
    else if (live.ndviMean >= 0.35) cPts += 15;
    else cPts += 5;
  } else {
    cPts += 10;
  }
  if (live?.soilMoisture != null && live.soilMoisture >= 0.15) cPts += 10;
  cPts = Math.min(100, cPts);

  // —— A: Aggregate (residue available to collect) ——
  const agro = d.agroSurplusKtpa && d.agroSurplusKtpa > 0 ? d.agroSurplusKtpa : d.netSurplusKtpa;
  const industrial = (d.sawdustKtpa || 0) * (params.sawdustCollectionPct / 100) + (d.bagasseKtpa || 0);
  // Pellets lean on dry agro + sawdust/bagasse; CBG on agro net surplus
  const available = isPellet ? agro + industrial : agro + industrial * 0.35;
  let aPts = 0;
  if (available >= params.netBiomassSurplusKtpa * 2) aPts += 55;
  else if (available >= params.netBiomassSurplusKtpa) aPts += 40;
  else if (available >= params.netBiomassSurplusKtpa * 0.5) aPts += 22;
  else if (available > 0) aPts += 10;
  if (isPellet) {
    if ((d.sawdustKtpa || 0) > 0) aPts += 12;
    if ((d.bagasseKtpa || 0) > 0) aPts += 10;
  } else {
    if ((d.bagasseKtpa || 0) > 0) aPts += 8;
    if (d.gobardhanEligible === false) aPts = Math.min(aPts, 35);
  }
  if (d.bhuvanBadge === "ok") aPts += 8;
  else if (d.bhuvanBadge === "warn") aPts += 3;
  aPts = Math.min(100, aPts);

  // —— P: Process (existing processors / plants in mode) ——
  let pPts = 0;
  if (isPellet) {
    if (pelletUnits === 0) pPts = 85;
    else if (pelletUnits <= 2) pPts = 65;
    else if (pelletUnits <= 5) pPts = 42;
    else pPts = 20;
    if (closed >= 2) pPts = Math.min(100, pPts + 12);
  } else {
    if (totalPlants === 0) pPts = 85;
    else if (functional === 0 && totalPlants <= 2) pPts = 68;
    else if (totalPlants <= 4) pPts = 48;
    else if (totalPlants <= 8) pPts = 30;
    else pPts = 15;
  }
  pPts = Math.min(100, pPts);

  // —— S: Sell (route to market — pipeline + haul anchors) ——
  let sPts = 0;
  const dist = d.pipelineDistanceKm;
  if (dist != null) {
    if (dist <= params.pipelineDirectKm) sPts += 50;
    else if (dist <= params.pipelineCascadeKm) sPts += 32;
    else if (dist <= params.nearestPipelineKm) sPts += 12;
    else sPts += 4;
  } else if (d.flagNearestPipeline) {
    sPts += 28;
  }
  if (mills >= 2) sPts += 20;
  else if (mills === 1) sPts += 12;
  if ((d.sawmillCount || 0) >= 5) sPts += 15;
  else if ((d.sawmillCount || 0) > 0) sPts += 8;
  if (d.hasLocationCoverage) sPts += 10;
  sPts = Math.min(100, sPts);

  const factors: CapsFactor[] = [
    {
      id: "cultivation",
      letter: "C",
      label: "Cultivate",
      level: levelFrom(cPts),
      score: cPts,
      headline:
        cPts >= 70 ? "Strong cultivate base" : cPts >= 45 ? "Moderate cultivate base" : "Thin cultivate signal",
      detail: live?.ndviMean != null ? `NDVI mean ${fmt(live.ndviMean, 2)}` : `${fmt(cropProdProxy, 0)} KTPA crop/surplus proxy`,
      metrics: [
        { label: "Crop / surplus proxy", value: `${fmt(cropProdProxy, 1)} KTPA` },
        { label: "Talukas mapped", value: String(d.talukaCount ?? 0) },
        { label: "NDVI (Agromonitoring)", value: live?.ndviMean != null ? fmt(live.ndviMean, 2) : "—" },
        { label: "Soil moisture", value: live?.soilMoisture != null ? fmt(live.soilMoisture, 3) : "—" },
      ],
    },
    {
      id: "available",
      letter: "A",
      label: "Aggregate",
      level: levelFrom(aPts),
      score: aPts,
      headline:
        aPts >= 70 ? "Strong residue to aggregate" : aPts >= 45 ? "Adequate residue to aggregate" : "Hard to aggregate enough residue",
      detail: `${fmt(available, 0)} KTPA combined`,
      metrics: [
        { label: "Agro surplus", value: `${fmt(agro, 1)} KTPA` },
        { label: "Sawdust + bagasse", value: `${fmt(industrial, 1)} KTPA` },
        { label: "Bhuvan/DES", value: d.bhuvanBadge || "—" },
        { label: "MSW share", value: d.mswShare != null ? `${fmt(d.mswShare * 100, 0)}%` : "—" },
      ],
    },
    {
      id: "competition",
      letter: "P",
      label: "Process",
      level: levelFrom(pPts),
      score: pPts,
      headline: isPellet
        ? pelletUnits === 0
          ? "Open process room — no pellet / briquette units"
          : `${pelletUnits} pellet processors · ${closed} closed`
        : totalPlants === 0
          ? "Open process room — no CBG plants"
          : `${totalPlants} CBG plants · ${functional} live`,
      detail: isPellet
        ? `${fmt(d.pelletCapacityTpd, 0)} TPD pellet capacity`
        : `${fmt(d.capacityTpd, 0)} TPD CBG capacity`,
      metrics: isPellet
        ? [
            { label: "Pellet / briquette units", value: String(pelletUnits) },
            { label: "Capacity", value: `${fmt(d.pelletCapacityTpd, 0)} TPD` },
            { label: "Closed / distressed", value: String(closed) },
            { label: "Sugar mills", value: String(mills) },
          ]
        : [
            { label: "CBG plants", value: String(totalPlants) },
            { label: "Functional / completed", value: String(functional) },
            { label: "Capacity", value: `${fmt(d.capacityTpd, 0)} TPD` },
            { label: "Sugar mills", value: String(mills) },
          ],
    },
    {
      id: "transport",
      letter: "S",
      label: "Sell",
      level: levelFrom(sPts),
      score: sPts,
      headline:
        sPts >= 70
          ? "Strong path to sell / evacuate"
          : sPts >= 45
            ? "Workable route to market"
            : "Weak sell / pipeline reach",
      detail:
        dist != null
          ? `Pipeline ${fmt(dist, 0)} km · ${mills} sugar mills`
          : `${mills} sugar mills · ${d.sawmillCount || 0} sawmills`,
      metrics: [
        { label: "Pipeline distance", value: dist != null ? `${fmt(dist, 1)} km` : "—" },
        {
          label: "Pipeline tier",
          value:
            dist == null
              ? "—"
              : dist <= params.pipelineDirectKm
                ? "Direct"
                : dist <= params.pipelineCascadeKm
                  ? "Cascade"
                  : "Far",
        },
        { label: "Sugar mills", value: String(mills) },
        { label: "Sawmills", value: String(d.sawmillCount || 0) },
      ],
    },
  ];

  const score = Math.round(cPts * 0.25 + aPts * 0.3 + pPts * 0.25 + sPts * 0.2);
  const weak = factors.filter((f) => f.level === "low").map((f) => f.label);
  const strong = factors.filter((f) => f.level === "high").map((f) => f.label);
  const summary =
    weak.length && strong.length
      ? `${strong.join(" + ")} high · ${weak.join(" + ")} low`
      : weak.length
        ? `Constrained on ${weak.join(", ").toLowerCase()}`
        : strong.length
          ? `${strong.join(", ")} leading`
          : "Balanced Cultivate · Aggregate · Process · Sell profile";

  return { score, factors, summary };
}

export function rankByCaps(
  districts: District[],
  params: ControlParams,
  plants: Plant[],
  mode: BusinessMode = "cbg"
) {
  return districts
    .map((d) => ({ d, caps: assessCaps(d, params, plants, null, mode) }))
    .sort((a, b) => b.caps.score - a.caps.score);
}
