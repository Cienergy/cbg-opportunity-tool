import type { ControlParams, District, Plant } from "./types";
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

/** C–A–P–S: Cultivation → Available residue → Competition → Transport */
export function assessCaps(
  d: District,
  params: ControlParams,
  plants: Plant[] = [],
  live?: {
    ndviMean?: number | null;
    soilMoisture?: number | null;
    tempC?: number | null;
  } | null
): CapsAssessment {
  const local = plantsInDistrict(plants, d);
  const functional =
    local.filter((p) => /functional|completed/i.test(p.status || "")).length || d.functionalCompleted;
  const totalPlants = Math.max(d.plantCount, local.length);
  const pelletUnits = d.pelletUnitCount || 0;
  const closed = d.closedPlantCount || 0;
  const mills = d.sugarMillCount || 0;

  // —— C: Cultivation (crop production / greenness / MSW share inverse) ——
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
    cPts += 10; // workbook-only baseline
  }
  if (live?.soilMoisture != null && live.soilMoisture >= 0.15) cPts += 10;
  cPts = Math.min(100, cPts);

  // —— A: Available residue (net surplus after competitor use) ——
  const agro = d.agroSurplusKtpa && d.agroSurplusKtpa > 0 ? d.agroSurplusKtpa : d.netSurplusKtpa;
  const industrial = (d.sawdustKtpa || 0) * (params.sawdustCollectionPct / 100) + (d.bagasseKtpa || 0);
  const available = agro + industrial;
  let aPts = 0;
  if (available >= params.netBiomassSurplusKtpa * 2) aPts += 55;
  else if (available >= params.netBiomassSurplusKtpa) aPts += 40;
  else if (available >= params.netBiomassSurplusKtpa * 0.5) aPts += 22;
  else if (available > 0) aPts += 10;
  if ((d.bagasseKtpa || 0) > 0) aPts += 10;
  if ((d.sawdustKtpa || 0) > 0) aPts += 10;
  if (d.gobardhanEligible === false) aPts = Math.min(aPts, 35);
  if (d.bhuvanBadge === "ok") aPts += 10;
  else if (d.bhuvanBadge === "warn") aPts += 4;
  aPts = Math.min(100, aPts);

  // —— P: Competition ——
  let pPts = 0;
  if (totalPlants === 0 && pelletUnits === 0) pPts = 85;
  else if (functional === 0 && totalPlants <= 2 && pelletUnits <= 2) pPts = 68;
  else if (totalPlants + pelletUnits <= 4) pPts = 52;
  else if (totalPlants + pelletUnits <= 8) pPts = 35;
  else pPts = 18;
  if (closed >= 2) pPts = Math.min(100, pPts + 12); // brownfield signal
  pPts = Math.min(100, pPts);

  // —— S: Transport (pipeline tier + mill/road anchors) ——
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
      label: "Cultivation",
      level: levelFrom(cPts),
      score: cPts,
      headline:
        cPts >= 70 ? "Strong crop / greenness signal" : cPts >= 45 ? "Moderate cultivation base" : "Thin cultivation signal",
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
      label: "Available residue",
      level: levelFrom(aPts),
      score: aPts,
      headline:
        aPts >= 70 ? "Healthy net residue available" : aPts >= 45 ? "Adequate available surplus" : "Residue constrained",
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
      label: "Competition",
      level: levelFrom(pPts),
      score: pPts,
      headline:
        totalPlants + pelletUnits === 0
          ? "Open catchment — low competition"
          : `${totalPlants} CBG · ${pelletUnits} pellet units · ${closed} closed`,
      detail: `${fmt(d.capacityTpd, 0)} TPD CBG · ${fmt(d.pelletCapacityTpd, 0)} TPD pellet`,
      metrics: [
        { label: "CBG plants", value: String(totalPlants) },
        { label: "Pellet / briquette", value: String(pelletUnits) },
        { label: "Closed plants", value: String(closed) },
        { label: "Functional / completed", value: String(functional) },
      ],
    },
    {
      id: "transport",
      letter: "S",
      label: "Transport",
      level: levelFrom(sPts),
      score: sPts,
      headline:
        sPts >= 70
          ? "Strong evacuation & haul anchors"
          : sPts >= 45
            ? "Workable transport access"
            : "Weak transport / pipeline reach",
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
          : "Balanced C–A–P–S profile";

  return { score, factors, summary };
}

export function rankByCaps(districts: District[], params: ControlParams, plants: Plant[]) {
  return districts
    .map((d) => ({ d, caps: assessCaps(d, params, plants) }))
    .sort((a, b) => b.caps.score - a.caps.score);
}
