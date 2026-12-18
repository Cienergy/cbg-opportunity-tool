export type BusinessMode = "cbg" | "pellet";

export type PillarWeightsCbg = {
  demand: number;
  biomass: number;
  pipeline: number;
  competition: number;
};

export type PillarWeightsPellet = {
  offtake: number;
  surplus: number;
  competition: number;
  logistics: number;
};

export type ControlParams = {
  netCbgDemandTpd: number;
  netBiomassSurplusKtpa: number;
  netEstDemand5yTpd: number;
  nearestPipelineKm: number;
  distanceFromLargeCityKm: number;
  strawBlendPct: number;
  industrialBlendPct: number;
  energyCropBlendPct: number;
  nearbyGaLimit: number;
  pipelineDirectKm: number;
  pipelineCascadeKm: number;
  competitorDefaultTpd: number;
  sawdustCollectionPct: number;
  pillarWeightsCbg: PillarWeightsCbg;
  pillarWeightsPellet: PillarWeightsPellet;
  cbgStatuses: string[];
};

export type District = {
  sr: number | null;
  stateCode: string | null;
  state: string | null;
  district: string | null;
  plantCount: number;
  capacityTpd: number;
  functionalCompleted: number;
  underConstruction: number;
  yetToStart: number;
  plants: string[];
  netSurplusKtpa: number;
  grossSurplusKtpa: number;
  wheatSurplus: number;
  riceSurplus: number;
  maizeSurplus: number;
  netTpdCbg: number;
  grossTpdCng: number;
  cngStations: number;
  currentDemandTpd: number;
  pngHh: number;
  est5yCngStations: number;
  futureDemandTpd: number;
  est5yPngHh: number;
  pipelineType: string | null;
  pipelineName: string | null;
  pipelineDistanceKm: number | null;
  pipelineMmscmd: number | null;
  feedstockUsedTpd: number;
  flagDemand: boolean | null;
  flagRawMaterial: boolean | null;
  flagNearestPipeline: boolean | null;
  flagLargeCity: boolean | null;
  flagEstDemand5y: boolean | null;
  govSupport: string | null;
  lat?: number | null;
  lon?: number | null;
  talukaCount?: number;
  agroSurplusKtpa?: number;
  sawdustKtpa?: number;
  bagasseKtpa?: number;
  sugarMillCount?: number;
  sawmillCount?: number;
  pelletUnitCount?: number;
  pelletCapacityTpd?: number;
  closedPlantCount?: number;
  locationCbgCount?: number;
  mswKtpa?: number;
  mswShare?: number;
  gobardhanEligible?: boolean;
  hasLocationCoverage?: boolean;
  bhuvanBadge?: "ok" | "warn" | "fail" | "unknown" | null;
  bhuvanPct?: number | null;
  desPct?: number | null;
};

export type GA = {
  sr: number | null;
  state: string | null;
  gaId: string | null;
  area: string | null;
  entity: string | null;
  authDate: string | null;
  plantCount: number;
  capacityTpd: number;
  functionalCompleted: number;
  underConstruction: number;
  yetToStart: number;
  plants: string[];
  netSurplusKtpa: number;
  grossSurplusKtpa: number;
  currentDemandTpd: number;
  futureDemandTpd: number;
  cngStations: number;
  pngHh: number;
  pipelineType: string | null;
  pipelineName: string | null;
  pipelineDistanceKm: number | null;
  pipelineMmscmd: number | null;
  feedstockUsedTpd: number;
  flagDemand: boolean | null;
  flagRawMaterial: boolean | null;
  flagNearestPipeline: boolean | null;
  govSupport: string | null;
};

export type Plant = {
  sn: number | null;
  projectId: string | null;
  state: string | null;
  stateCode: string | null;
  district: string | null;
  block: string | null;
  plantName: string | null;
  entityName: string | null;
  status: string | null;
  capacityTpd: number | null;
  feedstockTpd: number | null;
  address: string | null;
  detailUrl: string | null;
  qaFlag: string | null;
  kind?: string;
  source?: string;
  lat?: number | null;
  lon?: number | null;
};

export type Pipeline = {
  entity: string | null;
  name: string | null;
  regulation: string | null;
  status: string | null;
  authorisedKm: number | null;
  authorisedMmscmd: number | null;
  designMmscmd: number | null;
  operatingKm: number | null;
  underConstructionKm: number | null;
  monthlySuppliedMmscmd: number | null;
  utilisationPct: number | null;
  targetCompletion: string | null;
  states: string | null;
  districts: string | null;
};

export type Taluka = {
  state: string | null;
  district: string | null;
  taluka: string | null;
  totalSurplusT: number;
  totalSurplusKtpa: number;
  cropProductionT: number;
  sawdustT: number;
  lat: number | null;
  lon: number | null;
  napierT: number;
  mswT: number;
  riceT: number;
  wheatT: number;
  maizeT: number;
  sugarcaneT: number;
  cottonT: number;
  soybeanT: number;
};

export type SugarMill = {
  sr: number | null;
  factory: string | null;
  shortName: string | null;
  factoryCode: string | null;
  district: string | null;
  taluka: string | null;
  ratedTcd: number | null;
  status: string | null;
  include: boolean;
  caneCrushedT: number | null;
  bagasseSurplusT: number | null;
  pressMudT: number | null;
  caneTrashSurplusT: number | null;
  state: string | null;
  kind: "sugar-mill";
};

export type Sawmill = {
  sr: number | null;
  circle: string | null;
  division: string | null;
  district: string | null;
  taluka: string | null;
  name: string | null;
  sawUnits: number | null;
  woodProcessedT: number | null;
  sawdustGeneratedT: number | null;
  recoverableSawdustT: number | null;
  state: string | null;
  kind: "sawmill";
};

export type PelletUnit = {
  district: string | null;
  taluka: string | null;
  company: string | null;
  products: string | null;
  role: string | null;
  place: string | null;
  address: string | null;
  lat: number | null;
  lon: number | null;
  publishedCapacity: string | null;
  state: string | null;
  capacityTpd: number;
  include: boolean;
  kind: "pellet";
  status: string;
};

export type ClosedPlant = {
  district: string | null;
  taluka: string | null;
  name: string | null;
  status: string | null;
  products: string | null;
  place: string | null;
  address: string | null;
  lat: number | null;
  lon: number | null;
  state: string | null;
  kind: "closed-pellet";
};

export type TriangulationRow = {
  state: string | null;
  district: string | null;
  sheetSurplusT: number;
  bhuvanSurplusT: number;
  desResidueT: number;
  pctVsBhuvan: number | null;
  pctVsDes: number | null;
  badge: "ok" | "warn" | "fail" | "unknown";
};

export type Dataset = {
  generatedAt: string;
  product?: string;
  sourceFiles?: string[];
  sourceFile?: string;
  controlDefaults: ControlParams;
  assumptions: Record<string, { value: number; note: string | null }>;
  summaryStates: {
    state: string | null;
    plants: number;
    capacityTpd: number;
    demandTpd: number;
    surplusKtpa: number;
  }[];
  districts: District[];
  gas: GA[];
  plants: Plant[];
  pipelines: Pipeline[];
  talukas?: Taluka[];
  sugarMills?: SugarMill[];
  sawmills?: Sawmill[];
  pelletUnits?: PelletUnit[];
  closedPlants?: ClosedPlant[];
  triangulation?: TriangulationRow[];
  meta: {
    districtCount: number;
    gaCount: number;
    plantCount: number;
    pipelineCount: number;
    stateCount: number;
    talukaCount?: number;
    sugarMillCount?: number;
    sawmillCount?: number;
    pelletUnitCount?: number;
    closedPlantCount?: number;
    locationStateCount?: number;
  };
};

export function normalizeStateName(name: string | null | undefined): string {
  if (!name) return "";
  const n = name.trim().toLowerCase();
  const aliases: Record<string, string> = {
    "nct of delhi": "delhi",
    delhi: "delhi",
    orissa: "odisha",
    pondicherry: "puducherry",
    "andaman and nicobar": "andaman & nicobar",
    "andaman and nicobar islands": "andaman & nicobar",
    "dadra and nagar haveli": "dadra & nagar haveli and daman & diu",
    "daman and diu": "dadra & nagar haveli and daman & diu",
    "jammu and kashmir": "jammu & kashmir",
    tamilnadu: "tamil nadu",
  };
  return aliases[n] || n;
}

export function matchesState(a: string | null | undefined, b: string | null | undefined) {
  return normalizeStateName(a) === normalizeStateName(b);
}

function normalizeDistrictToken(name: string | null | undefined): string {
  return (name || "")
    .toLowerCase()
    .replace(/\bthe\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Resolve a district row from Scan/taluka names that may spell differently (e.g. Ahmadabad → Ahmedabad). */
export function findDistrictInState(
  districts: District[],
  state: string | null | undefined,
  district: string | null | undefined
): District | null {
  if (!district) return null;
  const pool = districts.filter((d) => matchesState(d.state, state));
  if (!pool.length) return null;

  const q = district.trim().toLowerCase();
  const exact = pool.find((d) => (d.district || "").toLowerCase() === q);
  if (exact) return exact;

  const nq = normalizeDistrictToken(district);
  const byToken = pool.find((d) => normalizeDistrictToken(d.district) === nq);
  if (byToken) return byToken;

  const aliases: Record<string, string> = {
    ahmadabad: "ahmedabad",
    ahmedabad: "ahmedabad",
    aravalli: "arvalli",
    arvalli: "arvalli",
    dohad: "dahod",
    dahod: "dahod",
    dang: "dang",
    chhotaudepur: "chhotaudepur",
    chhotaudaipur: "chhotaudepur",
  };
  const aliased = aliases[nq];
  if (aliased) {
    const hit = pool.find((d) => normalizeDistrictToken(d.district) === aliased);
    if (hit) return hit;
  }

  // Closest token by shared prefix / containment for short spelling drift
  let best: District | null = null;
  let bestScore = 0;
  for (const d of pool) {
    const nd = normalizeDistrictToken(d.district);
    if (!nd) continue;
    let score = 0;
    if (nd.includes(nq) || nq.includes(nd)) score = Math.min(nd.length, nq.length);
    else {
      let i = 0;
      while (i < nd.length && i < nq.length && nd[i] === nq[i]) i++;
      score = i;
    }
    if (score > bestScore && score >= Math.min(5, Math.min(nd.length, nq.length))) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export const DEFAULT_CBG_STATUSES = [
  "Functional",
  "Completed",
  "Under Construction",
  "Yet to start construction",
  "Yet to Start",
];
