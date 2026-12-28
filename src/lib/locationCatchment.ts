/**
 * PIN-radius catchment analysis for the Location tool.
 * Aggregates crop residue, other biomass, competitors, and cultivation signals.
 */
import type {
  BusinessMode,
  ClosedPlant,
  ControlParams,
  District,
  PelletUnit,
  Plant,
  Sawmill,
  SugarMill,
  Taluka,
} from "./types";
import { normalizeStateName } from "./types";
import { fmt, haversineKm } from "./utils";

export type CropLine = {
  id: string;
  label: string;
  ktpa: number;
  share: number;
};

export type LocationCheck = {
  id: string;
  label: string;
  pass: boolean;
  value: string;
  cutoff: string;
};

export type CatchmentPlant = Plant & { viaDistrict: string };
export type CatchmentPellet = PelletUnit & { distanceKm: number };
export type CatchmentClosed = ClosedPlant & { distanceKm: number };
export type CatchmentTaluka = Taluka & { distanceKm: number };

export type LocationCatchment = {
  talukas: CatchmentTaluka[];
  districtsHit: District[];
  totalSurplusKtpa: number;
  cropProductionKtpa: number;
  fieldCropKtpa: number;
  caneKtpa: number;
  sawdustKtpa: number;
  mswKtpa: number;
  napierKtpa: number;
  soybeanKtpa: number;
  bagasseKtpa: number;
  industrialKtpa: number;
  crops: CropLine[];
  topCrop: CropLine | null;
  mills: SugarMill[];
  sawmills: Sawmill[];
  plants: CatchmentPlant[];
  pellets: CatchmentPellet[];
  closed: CatchmentClosed[];
  competitors: number;
  pipelineKm: number | null;
  pipelineOk: boolean;
  demandTpd: number;
  checks: LocationCheck[];
  summary: string;
};

function ktpa(tons: number) {
  return tons / 1000;
}

function districtKey(state: string | null | undefined, district: string | null | undefined) {
  return `${normalizeStateName(state)}|${(district || "").toLowerCase()}`;
}

/** Residue streams for one taluka, largest first, zero streams dropped. */
export function residueStreams(t: Taluka): { label: string; ktpa: number }[] {
  return [
    { label: "Rice straw", t: t.riceT || 0 },
    { label: "Wheat straw", t: t.wheatT || 0 },
    { label: "Maize stover", t: t.maizeT || 0 },
    { label: "Cane trash", t: t.sugarcaneT || 0 },
    { label: "Cotton stalk", t: t.cottonT || 0 },
    { label: "Soybean", t: t.soybeanT || 0 },
    { label: "Sawdust", t: t.sawdustT || 0 },
    { label: "MSW", t: t.mswT || 0 },
    { label: "Napier", t: t.napierT || 0 },
  ]
    .filter((line) => line.t > 0)
    .sort((a, b) => b.t - a.t)
    .map((line) => ({ label: line.label, ktpa: ktpa(line.t) }));
}

export function dominantCrop(t: Taluka): { label: string; ktpa: number } {
  return residueStreams(t)[0] || { label: "—", ktpa: 0 };
}

export function buildLocationCatchment(opts: {
  center: { lat: number; lon: number };
  radiusKm: number;
  talukas: Taluka[];
  districts: District[];
  plants: Plant[];
  pellets: PelletUnit[];
  closed: ClosedPlant[];
  mills: SugarMill[];
  sawmills: Sawmill[];
  host: District;
  params: ControlParams;
  mode: BusinessMode;
}): LocationCatchment {
  const {
    center,
    radiusKm: R,
    talukas,
    districts,
    plants,
    pellets,
    closed,
    mills,
    sawmills,
    host,
    params,
    mode,
  } = opts;

  const inRadius: CatchmentTaluka[] = talukas
    .filter((t) => t.lat != null && t.lon != null)
    .map((t) => ({
      ...t,
      distanceKm: haversineKm(center, { lat: t.lat!, lon: t.lon! }),
    }))
    .filter((t) => t.distanceKm <= R)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const hitKeys = new Set<string>();
  const hitTalukaKeys = new Set<string>();
  let riceT = 0;
  let wheatT = 0;
  let maizeT = 0;
  let caneT = 0;
  let cottonT = 0;
  let soybeanT = 0;
  let sawdustT = 0;
  let mswT = 0;
  let napierT = 0;
  let totalT = 0;
  let cropProdT = 0;

  for (const t of inRadius) {
    riceT += t.riceT || 0;
    wheatT += t.wheatT || 0;
    maizeT += t.maizeT || 0;
    caneT += t.sugarcaneT || 0;
    cottonT += t.cottonT || 0;
    soybeanT += t.soybeanT || 0;
    sawdustT += t.sawdustT || 0;
    mswT += t.mswT || 0;
    napierT += t.napierT || 0;
    totalT += t.totalSurplusT || 0;
    cropProdT += t.cropProductionT || 0;
    if (t.district) hitKeys.add(districtKey(t.state, t.district));
    hitTalukaKeys.add(
      `${normalizeStateName(t.state)}|${(t.district || "").toLowerCase()}|${(t.taluka || "").toLowerCase()}`
    );
  }

  const districtsHit = districts.filter((d) => hitKeys.has(districtKey(d.state, d.district)));

  const millIn = mills.filter((m) => {
    if (!m.include) return false;
    const tk = `${normalizeStateName(m.state)}|${(m.district || "").toLowerCase()}|${(m.taluka || "").toLowerCase()}`;
    if (hitTalukaKeys.has(tk)) return true;
    return hitKeys.has(districtKey(m.state, m.district));
  });
  const sawIn = sawmills.filter((s) => hitKeys.has(districtKey(s.state, s.district)));
  const bagasseT = millIn.reduce((s, m) => s + (m.bagasseSurplusT || 0), 0);

  const plantsIn: CatchmentPlant[] = [];
  for (const p of plants) {
    if (!p.district) continue;
    if (hitKeys.has(districtKey(p.state, p.district))) {
      plantsIn.push({ ...p, viaDistrict: p.district });
    }
  }

  const pelletsIn: CatchmentPellet[] = pellets
    .filter((p) => p.lat != null && p.lon != null)
    .map((p) => ({
      ...p,
      distanceKm: haversineKm(center, { lat: p.lat!, lon: p.lon! }),
    }))
    .filter((p) => p.distanceKm <= R)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const closedIn: CatchmentClosed[] = closed
    .filter((p) => p.lat != null && p.lon != null)
    .map((p) => ({
      ...p,
      distanceKm: haversineKm(center, { lat: p.lat!, lon: p.lon! }),
    }))
    .filter((p) => p.distanceKm <= R)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const totalSurplusKtpa = ktpa(totalT);
  const cropLines: CropLine[] = [
    { id: "rice", label: "Rice / paddy straw", ktpa: ktpa(riceT), share: 0 },
    { id: "wheat", label: "Wheat straw", ktpa: ktpa(wheatT), share: 0 },
    { id: "maize", label: "Maize stover", ktpa: ktpa(maizeT), share: 0 },
    { id: "sugarcane", label: "Sugarcane / cane trash", ktpa: ktpa(caneT), share: 0 },
    { id: "cotton", label: "Cotton stalk", ktpa: ktpa(cottonT), share: 0 },
    { id: "soybean", label: "Soybean residue", ktpa: ktpa(soybeanT), share: 0 },
  ]
    .map((c) => ({ ...c, share: totalSurplusKtpa > 0 ? c.ktpa / totalSurplusKtpa : 0 }))
    .sort((a, b) => b.ktpa - a.ktpa);

  const topCrop = cropLines.find((c) => c.ktpa > 0) || null;
  const fieldCropKtpa = ktpa(riceT + wheatT + maizeT + cottonT);
  const caneKtpa = ktpa(caneT);
  const sawdustKtpa = ktpa(sawdustT);
  const mswKtpa = ktpa(mswT);
  const napierKtpa = ktpa(napierT);
  const soybeanKtpa = ktpa(soybeanT);
  const bagasseKtpa = ktpa(bagasseT);
  const industrialKtpa = sawdustKtpa + mswKtpa + soybeanKtpa + bagasseKtpa;

  const isPellet = mode === "pellet";
  const competitors = isPellet ? pelletsIn.length : plantsIn.length;

  const pipelineKm = host.pipelineDistanceKm ?? null;
  const pipelineOk =
    !!host.flagNearestPipeline ||
    (pipelineKm != null && pipelineKm <= params.pipelineCascadeKm) ||
    /operational|common carrier/i.test(host.pipelineType || "");
  const demandTpd = host.currentDemandTpd ?? 0;

  const checks: LocationCheck[] = [
    {
      id: "biomass",
      label: `Biomass in radius ≥ ${params.netBiomassSurplusKtpa} KTPA`,
      pass: totalSurplusKtpa >= params.netBiomassSurplusKtpa,
      value: `${fmt(totalSurplusKtpa, 0)} KTPA`,
      cutoff: `≥ ${params.netBiomassSurplusKtpa}`,
    },
    {
      id: "field",
      label: "Field crop residue ≥ 100 KTPA",
      pass: fieldCropKtpa >= 100,
      value: `${fmt(fieldCropKtpa, 0)} KTPA`,
      cutoff: "≥ 100",
    },
    isPellet
      ? {
          id: "industrial",
          label: "Sawdust / bagasse / MSW ≥ 10 KTPA",
          pass: industrialKtpa >= 10,
          value: `${fmt(industrialKtpa, 0)} KTPA`,
          cutoff: "≥ 10",
        }
      : {
          id: "cane",
          label: "Cane residue ≥ 50 KTPA",
          pass: caneKtpa >= 50,
          value: `${fmt(caneKtpa, 0)} KTPA`,
          cutoff: "≥ 50",
        },
    {
      id: "pipeline",
      label: "Pipeline within reach",
      pass: pipelineOk,
      value: pipelineKm != null ? `${fmt(pipelineKm, 0)} km` : host.pipelineName || (pipelineOk ? "Yes" : "No"),
      cutoff: `≤ ${params.pipelineCascadeKm} km`,
    },
    ...(isPellet
      ? []
      : [
          {
            id: "demand",
            label: "District gas demand ≥ 3 TPD",
            pass: demandTpd >= params.netCbgDemandTpd,
            value: `${fmt(demandTpd, 1)} TPD`,
            cutoff: `≥ ${params.netCbgDemandTpd}`,
          } satisfies LocationCheck,
        ]),
    {
      id: "competition",
      label: isPellet ? "Pellet competitors ≤ 8" : "CBG plants ≤ 8",
      pass: competitors <= 8,
      value: isPellet
        ? `${pelletsIn.length} units${closedIn.length ? ` · ${closedIn.length} closed` : ""}`
        : `${plantsIn.length} plants in nearby districts`,
      cutoff: "≤ 8",
    },
  ];

  const passCount = checks.filter((c) => c.pass).length;
  const failed = checks.filter((c) => !c.pass).map((c) => c.label);
  const summary =
    failed.length === 0
      ? `Strong catchment inside ${R} km`
      : `${passCount}/${checks.length} checks pass · soft on ${failed[0]?.toLowerCase() || "metrics"}`;

  return {
    talukas: inRadius,
    districtsHit,
    totalSurplusKtpa,
    cropProductionKtpa: ktpa(cropProdT),
    fieldCropKtpa,
    caneKtpa,
    sawdustKtpa,
    mswKtpa,
    napierKtpa,
    soybeanKtpa,
    bagasseKtpa,
    industrialKtpa,
    crops: cropLines,
    topCrop,
    mills: millIn,
    sawmills: sawIn,
    plants: plantsIn,
    pellets: pelletsIn,
    closed: closedIn,
    competitors,
    pipelineKm,
    pipelineOk,
    demandTpd,
    checks,
    summary,
  };
}
