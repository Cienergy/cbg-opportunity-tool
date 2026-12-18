import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const cbgPath = path.join(root, "data", "CBG Analysis with Summary 3Y. incl.xlsx");
const locPath = path.join(root, "data", "Location Analysis - PAN India (Investor v5).xlsx");
const outDir = path.join(root, "public", "data");

const STATE_ABBR = {
  AN: "Andaman & Nicobar",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CH: "Chandigarh",
  CG: "Chhattisgarh",
  DN: "Dadra & Nagar Haveli and Daman & Diu",
  DD: "Dadra & Nagar Haveli and Daman & Diu",
  DL: "Delhi",
  GA: "Goa",
  GJ: "Gujarat",
  HR: "Haryana",
  HP: "Himachal Pradesh",
  JK: "Jammu & Kashmir",
  JH: "Jharkhand",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MP: "Madhya Pradesh",
  MH: "Maharashtra",
  MN: "Manipur",
  ML: "Meghalaya",
  MZ: "Mizoram",
  NL: "Nagaland",
  OR: "Odisha",
  OD: "Odisha",
  PY: "Puducherry",
  PB: "Punjab",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TN: "Tamil Nadu",
  TS: "Telangana",
  TE: "Telangana",
  TR: "Tripura",
  UP: "Uttar Pradesh",
  UK: "Uttarakhand",
  UT: "Uttarakhand",
  WB: "West Bengal",
};

const yn = (v) => {
  if (v == null || v === "") return null;
  const s = String(v).trim().toUpperCase();
  if (s === "Y" || s === "YES" || s === "TRUE") return true;
  if (s === "N" || s === "NO" || s === "FALSE") return false;
  return null;
};

const num = (v) => {
  if (v == null || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

const str = (v) => (v == null ? null : String(v).trim() || null);

function expandState(codeOrName) {
  if (!codeOrName) return null;
  const s = String(codeOrName).trim();
  if (STATE_ABBR[s.toUpperCase()]) return STATE_ABBR[s.toUpperCase()];
  return s;
}

function sheetRows(wb, name) {
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true });
}

function normKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function districtKey(state, district) {
  return `${normKey(state)}|${normKey(district)}`;
}

function parseControl(rows) {
  const pick = (label) => {
    const row = rows.find((r) => r?.[0] === label);
    return row ? num(row[2] ?? row[3]) : null;
  };
  return {
    netCbgDemandTpd: pick("Net CBG Demand") ?? 3,
    netBiomassSurplusKtpa: pick("Net Biomass Surplus") ?? 50,
    netEstDemand5yTpd: pick("Net Est Demand 5Y") ?? 10,
    nearestPipelineKm: pick("Nearest Pipeline") ?? 3000,
    distanceFromLargeCityKm: pick("Distance from large city") ?? 0,
    strawBlendPct: pick("Straws (PS, CT, MS)") ?? 0,
    industrialBlendPct: pick("Industrials (PM, OFMSW, TS)") ?? 0,
    energyCropBlendPct: pick("Energy Crops") ?? 0,
    nearbyGaLimit: 8,
    pipelineDirectKm: 75,
    pipelineCascadeKm: 300,
    competitorDefaultTpd: 30,
    sawdustCollectionPct: 80,
    pillarWeightsCbg: { demand: 30, biomass: 30, pipeline: 25, competition: 15 },
    pillarWeightsPellet: { offtake: 25, surplus: 40, competition: 25, logistics: 10 },
  };
}

function parseAssumptions(rows) {
  const out = {};
  for (const r of rows) {
    if (!r?.[0] || r[0] === "Parameter") continue;
    if (typeof r[1] === "number") out[String(r[0])] = { value: r[1], note: r[2] ?? null };
  }
  return out;
}

function parseSummaryStates(rows) {
  const start = rows.findIndex((r) => r?.[0] === "State" && String(r?.[1] || "").includes("CBG"));
  const states = [];
  for (let i = start + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[0] || String(r[0]).startsWith("Source:")) break;
    states.push({
      state: str(r[0]),
      plants: num(r[1]) ?? 0,
      capacityTpd: num(r[2]) ?? 0,
      demandTpd: num(r[3]) ?? 0,
      surplusKtpa: num(r[4]) ?? 0,
    });
  }
  return states;
}

function parseDistricts(rows) {
  const out = [];
  for (let i = 2; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[2]) continue;
    const stateCode = str(r[1]);
    out.push({
      sr: num(r[0]),
      stateCode,
      state: expandState(stateCode),
      district: str(r[2]),
      plantCount: num(r[3]) ?? 0,
      capacityTpd: num(r[4]) ?? 0,
      functionalCompleted: num(r[5]) ?? 0,
      underConstruction: num(r[6]) ?? 0,
      yetToStart: num(r[7]) ?? 0,
      plants: [str(r[8]), str(r[9]), str(r[10])].filter(Boolean),
      netSurplusKtpa: num(r[11]) ?? 0,
      grossSurplusKtpa: num(r[12]) ?? 0,
      wheatSurplus: num(r[13]) ?? 0,
      riceSurplus: num(r[14]) ?? 0,
      maizeSurplus: num(r[15]) ?? 0,
      netTpdCbg: num(r[16]) ?? 0,
      grossTpdCng: num(r[17]) ?? 0,
      cngStations: num(r[18]) ?? 0,
      currentDemandTpd: num(r[19]) ?? 0,
      pngHh: num(r[20]) ?? 0,
      est5yCngStations: num(r[21]) ?? 0,
      futureDemandTpd: num(r[22]) ?? 0,
      est5yPngHh: num(r[23]) ?? 0,
      pipelineType: str(r[24]),
      pipelineName: str(r[25]),
      pipelineDistanceKm: num(r[26]),
      pipelineMmscmd: num(r[27]),
      feedstockUsedTpd: num(r[28]) ?? 0,
      flagDemand: yn(r[29]),
      flagRawMaterial: yn(r[30]),
      flagNearestPipeline: yn(r[31]),
      flagLargeCity: yn(r[32]),
      flagEstDemand5y: yn(r[33]),
      govSupport: str(r[35]),
    });
  }
  return out;
}

function parseGas(rows) {
  const out = [];
  for (let i = 2; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[3] && !r?.[4]) continue;
    const stateRaw = str(r[2]);
    out.push({
      sr: num(r[1]),
      state: expandState(stateRaw) || stateRaw,
      gaId: str(r[3]),
      area: str(r[4]),
      entity: str(r[5]),
      authDate: str(r[6]),
      plantCount: num(r[7]) ?? 0,
      capacityTpd: num(r[8]) ?? 0,
      functionalCompleted: num(r[9]) ?? 0,
      underConstruction: num(r[10]) ?? 0,
      yetToStart: num(r[11]) ?? 0,
      plants: [str(r[12]), str(r[13]), str(r[14])].filter(Boolean),
      netSurplusKtpa: num(r[15]) ?? 0,
      grossSurplusKtpa: num(r[16]) ?? 0,
      wheatSurplus: num(r[17]) ?? 0,
      riceSurplus: num(r[18]) ?? 0,
      maizeSurplus: num(r[19]) ?? 0,
      netTpdCbg: num(r[20]) ?? 0,
      grossTpdCng: num(r[21]) ?? 0,
      cngStations: num(r[22]) ?? 0,
      currentDemandTpd: num(r[23]) ?? 0,
      pngHh: num(r[24]) ?? 0,
      est5yCngStations: num(r[25]) ?? 0,
      futureDemandTpd: num(r[26]) ?? 0,
      est5yPngHh: num(r[27]) ?? 0,
      pipelineType: str(r[28]),
      pipelineName: str(r[29]),
      pipelineDistanceKm: num(r[30]),
      pipelineMmscmd: num(r[31]),
      feedstockUsedTpd: num(r[32]) ?? 0,
      flagDemand: yn(r[33]),
      flagRawMaterial: yn(r[34]),
      flagNearestPipeline: yn(r[35]),
      govSupport: str(r[40]),
    });
  }
  return out;
}

function parsePlants(rows) {
  const header = rows[0];
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  const g = (r, key) => r[idx[key]];
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!g(r, "project_id")) continue;
    out.push({
      sn: num(g(r, "sn")),
      projectId: str(g(r, "project_id")),
      state: str(g(r, "state_name")),
      stateCode: str(g(r, "state_code")),
      district: str(g(r, "district_name")),
      block: str(g(r, "block_name")),
      plantName: str(g(r, "project_name")),
      entityName: str(g(r, "entity_name")),
      status: str(g(r, "status_label")),
      capacityTpd: num(g(r, "capacity_tpd_verified")) ?? num(g(r, "gas_production_capacity")),
      feedstockTpd: num(g(r, "solid_feedstock_capacity")),
      address: str(g(r, "street_area_address")),
      detailUrl: str(g(r, "detail_url")),
      qaFlag: str(g(r, "capacity_qa_flag")),
      kind: "cbg",
      source: "cbg-analysis",
    });
  }
  return out;
}

function parsePipelines(rows) {
  const out = [];
  for (let i = 4; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[1]) continue;
    out.push({
      entity: str(r[0]),
      name: str(r[1]),
      regulation: str(r[2]),
      status: str(r[3]),
      authorisedKm: num(r[4]),
      authorisedMmscmd: num(r[5]),
      designMmscmd: num(r[6]),
      operatingKm: num(r[7]),
      underConstructionKm: num(r[8]),
      monthlySuppliedMmscmd: num(r[9]),
      utilisationPct: num(r[10]),
      targetCompletion: str(r[11]),
      states: str(r[12]),
      districts: str(r[13]),
    });
  }
  return out;
}

function findCropNetCols(headerCropRow) {
  const wanted = {
    rice: /^(rice|paddy)/i,
    wheat: /^wheat/i,
    maize: /^maize/i,
    sugarcane: /^sugarcane/i,
    cotton: /^cotton/i,
    soybean: /^soyabean|^soybean/i,
  };
  const found = {};
  for (let c = 4; c < headerCropRow.length; c++) {
    const name = headerCropRow[c];
    if (!name) continue;
    for (const [key, re] of Object.entries(wanted)) {
      if (found[key] == null && re.test(String(name))) found[key] = c + 3; // Net surplus is 4th of crop block
    }
  }
  return found;
}

function parseTalukas(rows) {
  const cropCols = findCropNetCols(rows[2] || []);
  const out = [];
  for (let i = 4; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[1] || !r?.[3]) continue;
    const totalSurplusT = num(r[196]) ?? 0;
    const lat = num(r[206]);
    const lon = num(r[207]);
    out.push({
      state: str(r[1]),
      district: str(r[2]),
      taluka: str(r[3]),
      totalSurplusT,
      totalSurplusKtpa: totalSurplusT / 1000,
      cropProductionT: num(r[197]) ?? 0,
      sawdustT: num(r[198]) ?? 0,
      lat,
      lon,
      napierT: num(r[208]) ?? 0,
      mswT: num(r[210]) ?? 0,
      riceT: num(r[cropCols.rice]) ?? 0,
      wheatT: num(r[cropCols.wheat]) ?? 0,
      maizeT: num(r[cropCols.maize]) ?? 0,
      sugarcaneT: num(r[cropCols.sugarcane]) ?? 0,
      cottonT: num(r[cropCols.cotton]) ?? 0,
      soybeanT: num(r[cropCols.soybean]) ?? 0,
    });
  }
  return out;
}

function parseSugarMills(rows) {
  const out = [];
  for (let i = 4; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[1] || String(r[0]).toUpperCase().includes("TABLE") || String(r[0]).toLowerCase().includes("sawmill")) {
      if (String(r?.[0] || "").toUpperCase().includes("SAWMILL") || String(r?.[0] || "").toUpperCase().includes("TABLE 2")) break;
      continue;
    }
    if (num(r[0]) == null && !r[1]) continue;
    if (!r[1] || typeof r[1] !== "string") continue;
    out.push({
      sr: num(r[0]),
      factory: str(r[1]),
      shortName: str(r[2]),
      factoryCode: str(r[3]),
      district: str(r[4]),
      taluka: str(r[5]),
      ratedTcd: num(r[6]),
      status: str(r[9]),
      include: num(r[10]) === 1,
      caneCrushedT: num(r[11]),
      bagasseSurplusT: num(r[13]),
      pressMudT: num(r[14]),
      caneTrashSurplusT: num(r[16]),
      state: str(r[17]),
      kind: "sugar-mill",
    });
  }
  return out;
}

function parseSawmills(rows) {
  const start = rows.findIndex((r) => String(r?.[0] || "").includes("TABLE 2"));
  const headerIdx = start >= 0 ? start + 1 : -1;
  const out = [];
  if (headerIdx < 0) return out;
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[3] && !r?.[5]) continue;
    if (String(r[0] || "").toUpperCase().includes("TABLE")) break;
    out.push({
      sr: num(r[0]),
      circle: str(r[1]),
      division: str(r[2]),
      district: str(r[3]),
      taluka: str(r[4]),
      name: str(r[5]),
      sawUnits: num(r[7]),
      woodProcessedT: num(r[9]),
      sawdustGeneratedT: num(r[10]),
      recoverableSawdustT: num(r[11]),
      state: str(r[13]),
      kind: "sawmill",
    });
  }
  return out;
}

function parsePelletUnits(rows, defaultTpd = 30) {
  const out = [];
  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[2]) continue;
    const include = String(r[15] || "").toLowerCase() !== "no";
    out.push({
      district: str(r[0]),
      taluka: str(r[1]),
      company: str(r[2]),
      products: str(r[3]),
      role: str(r[4]),
      place: str(r[5]),
      address: str(r[6]),
      lat: num(r[7]),
      lon: num(r[8]),
      publishedCapacity: str(r[11]),
      state: str(r[17]),
      capacityTpd: num(r[18]) ?? defaultTpd,
      include,
      kind: "pellet",
      status: "operating",
    });
  }
  return out;
}

function parseClosedPlants(rows) {
  const out = [];
  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[2]) continue;
    const note = str(r[13]) || "";
    let state = null;
    const m = note.match(/,\s*([A-Za-z &]+)\s+\d{6}/) || String(r[7] || "").match(/,\s*([A-Za-z &]+)\s+\d{6}/);
    if (m) state = m[1].trim();
    // Heuristic from common MH districts if missing
    out.push({
      district: str(r[0]),
      taluka: str(r[1]),
      name: str(r[2]),
      status: str(r[3]) || "permanently_closed",
      products: str(r[4]),
      place: str(r[6]),
      address: str(r[7]),
      lat: num(r[8]),
      lon: num(r[9]),
      state,
      kind: "closed-pellet",
    });
  }
  return out;
}

function parseLocationCbg(rows) {
  const out = [];
  for (let i = 3; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[0] && !r?.[1]) continue;
    out.push({
      projectId: str(r[0]),
      plantName: str(r[1]),
      entityName: str(r[2]),
      district: str(r[15]) || str(r[3]),
      block: str(r[16]) || str(r[4]),
      status: str(r[7]),
      capacityTpd: num(r[9]) ?? num(r[8]),
      feedstockTpd: num(r[11]),
      address: str(r[13]),
      detailUrl: str(r[14]),
      state: str(r[20]),
      cropResidueUseT: num(r[18]) ?? 0,
      include: num(r[17]) !== 0,
      kind: "cbg",
      source: "location-analysis",
    });
  }
  return out;
}

function parseTriangulation(rows) {
  const districtAgg = new Map();
  for (let i = 4; i < rows.length; i++) {
    const r = rows[i];
    if (!r?.[0] || !r?.[1] || r[1] === "State total") continue;
    if (String(r[0]).toLowerCase().includes("district")) continue;
    const key = districtKey(r[0], r[1]);
    const cur = districtAgg.get(key) || {
      state: str(r[0]),
      district: str(r[1]),
      sheetSurplusT: 0,
      bhuvanSurplusT: 0,
      desResidueT: 0,
      checks: { ok: 0, warn: 0, fail: 0, total: 0 },
    };
    cur.sheetSurplusT += num(r[4]) ?? 0;
    cur.bhuvanSurplusT += num(r[5]) ?? 0;
    cur.desResidueT += num(r[7]) ?? 0;
    cur.checks.total += 1;
    const check = String(r[13] || "");
    if (check.includes("✓")) cur.checks.ok += 1;
    else if (check.includes("⚠")) cur.checks.warn += 1;
    else if (check.includes("✗")) cur.checks.fail += 1;
    districtAgg.set(key, cur);
  }
  return [...districtAgg.values()].map((d) => {
    const pctVsBhuvan = d.bhuvanSurplusT ? (d.sheetSurplusT - d.bhuvanSurplusT) / d.bhuvanSurplusT : null;
    const pctVsDes = d.desResidueT ? (d.sheetSurplusT - d.desResidueT) / d.desResidueT : null;
    let badge = "unknown";
    const best = Math.min(
      pctVsBhuvan == null ? Infinity : Math.abs(pctVsBhuvan),
      pctVsDes == null ? Infinity : Math.abs(pctVsDes)
    );
    if (best !== Infinity) {
      if (best <= 0.1) badge = "ok";
      else if (best <= 0.25) badge = "warn";
      else badge = "fail";
    }
    return { ...d, pctVsBhuvan, pctVsDes, badge };
  });
}

function enrichDistricts(districts, {
  talukas,
  sugarMills,
  sawmills,
  pelletUnits,
  closedPlants,
  locationCbg,
  triangulation,
}) {
  const byDistrict = (items, getState, getDistrict) => {
    const m = new Map();
    for (const item of items) {
      const key = districtKey(getState(item), getDistrict(item));
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(item);
    }
    return m;
  };

  const talByD = byDistrict(talukas, (t) => t.state, (t) => t.district);
  const millByD = byDistrict(sugarMills, (t) => t.state, (t) => t.district);
  const sawByD = byDistrict(sawmills, (t) => t.state, (t) => t.district);
  const pelByD = byDistrict(
    pelletUnits.filter((p) => p.include),
    (t) => t.state,
    (t) => t.district
  );
  const closedByD = byDistrict(closedPlants, (t) => t.state, (t) => t.district);
  const locCbgByD = byDistrict(locationCbg, (t) => t.state, (t) => t.district);
  const triByD = new Map(triangulation.map((t) => [districtKey(t.state, t.district), t]));

  return districts.map((d) => {
    const key = districtKey(d.state, d.district);
    const tals = talByD.get(key) || [];
    const mills = millByD.get(key) || [];
    const saws = sawByD.get(key) || [];
    const pels = pelByD.get(key) || [];
    const closed = closedByD.get(key) || [];
    const locPlants = locCbgByD.get(key) || [];
    const tri = triByD.get(key);

    let lat = null;
    let lon = null;
    const withCoords = tals.filter((t) => t.lat != null && t.lon != null);
    if (withCoords.length) {
      lat = withCoords.reduce((s, t) => s + t.lat, 0) / withCoords.length;
      lon = withCoords.reduce((s, t) => s + t.lon, 0) / withCoords.length;
    }

    const agroSurplusT = tals.reduce((s, t) => s + (t.totalSurplusT || 0), 0);
    const sawdustT = tals.reduce((s, t) => s + (t.sawdustT || 0), 0) ||
      saws.reduce((s, t) => s + (t.recoverableSawdustT || 0), 0);
    const bagasseT = mills.reduce((s, t) => s + (t.bagasseSurplusT || 0), 0);
    const pelletCapTpd = pels.reduce((s, t) => s + (t.capacityTpd || 0), 0);
    const mswT = tals.reduce((s, t) => s + (t.mswT || 0), 0);
    const mswShare = agroSurplusT + mswT > 0 ? mswT / (agroSurplusT + mswT) : 0;

    return {
      ...d,
      lat,
      lon,
      talukaCount: tals.length,
      agroSurplusKtpa: agroSurplusT / 1000,
      sawdustKtpa: sawdustT / 1000,
      bagasseKtpa: bagasseT / 1000,
      sugarMillCount: mills.length,
      sawmillCount: saws.length,
      pelletUnitCount: pels.length,
      pelletCapacityTpd: pelletCapTpd,
      closedPlantCount: closed.length,
      locationCbgCount: locPlants.length,
      mswKtpa: mswT / 1000,
      mswShare,
      gobardhanEligible: mswShare < 0.5,
      hasLocationCoverage: tals.length > 0 || mills.length > 0 || pels.length > 0,
      bhuvanBadge: tri?.badge || null,
      bhuvanPct: tri?.pctVsBhuvan ?? null,
      desPct: tri?.pctVsDes ?? null,
    };
  });
}

function dedupeCbgPlants(cbgPlants, locationCbg) {
  const byId = new Map();
  for (const p of locationCbg) {
    if (!p.projectId) continue;
    byId.set(String(p.projectId), {
      ...p,
      block: p.block,
      qaFlag: null,
      stateCode: null,
    });
  }
  for (const p of cbgPlants) {
    const id = p.projectId ? String(p.projectId) : null;
    if (id && byId.has(id)) {
      const existing = byId.get(id);
      byId.set(id, {
        ...existing,
        ...p,
        district: existing.district || p.district,
        block: existing.block || p.block,
        capacityTpd: existing.capacityTpd ?? p.capacityTpd,
        feedstockTpd: existing.feedstockTpd ?? p.feedstockTpd,
        source: "merged",
      });
    } else if (id) {
      byId.set(id, p);
    } else {
      byId.set(`anon-${byId.size}`, p);
    }
  }
  return [...byId.values()];
}

console.log("Reading workbooks…");
const cbgWb = XLSX.readFile(cbgPath, { cellDates: true });
const locWb = XLSX.readFile(locPath, { cellDates: true });
fs.mkdirSync(outDir, { recursive: true });

const control = parseControl(sheetRows(cbgWb, "Control"));
const assumptions = parseAssumptions(sheetRows(cbgWb, "Assumptions"));
const summaryStates = parseSummaryStates(sheetRows(cbgWb, "Summary"));
const districtsRaw = parseDistricts(sheetRows(cbgWb, "All States (2)"));
const gas = parseGas(sheetRows(cbgWb, "GAs"));
const cbgPlants = parsePlants(sheetRows(cbgWb, "CBG Plants"));
const pipelines = parsePipelines(sheetRows(cbgWb, "Pipeline Data"));

const talukas = parseTalukas(sheetRows(locWb, "Agro-Residue"));
const sugarMills = parseSugarMills(sheetRows(locWb, "Industrial Residue"));
const sawmills = parseSawmills(sheetRows(locWb, "Industrial Residue"));
const pelletUnits = parsePelletUnits(sheetRows(locWb, "Pellets-Briq List"), control.competitorDefaultTpd);
const closedPlants = parseClosedPlants(sheetRows(locWb, "Closed Pellets-Briq Plants"));
const locationCbg = parseLocationCbg(sheetRows(locWb, "CBG Plants List"));
const triangulation = parseTriangulation(sheetRows(locWb, "Triangulation"));

const plants = dedupeCbgPlants(cbgPlants, locationCbg);
const districts = enrichDistricts(districtsRaw, {
  talukas,
  sugarMills,
  sawmills,
  pelletUnits,
  closedPlants,
  locationCbg,
  triangulation,
});

const payload = {
  generatedAt: new Date().toISOString(),
  product: "Canopy Desk",
  sourceFiles: [
    "CBG Analysis with Summary 3Y. incl.xlsx",
    "Location Analysis - PAN India (Investor v5).xlsx",
  ],
  controlDefaults: control,
  assumptions,
  summaryStates,
  districts,
  gas,
  plants,
  pipelines,
  talukas,
  sugarMills: sugarMills.filter((m) => m.include !== false),
  sawmills,
  pelletUnits: pelletUnits.filter((p) => p.include),
  closedPlants,
  triangulation,
  meta: {
    districtCount: districts.length,
    gaCount: gas.length,
    plantCount: plants.length,
    pipelineCount: pipelines.length,
    stateCount: new Set(districts.map((d) => d.state).filter(Boolean)).size,
    talukaCount: talukas.length,
    sugarMillCount: sugarMills.filter((m) => m.include !== false).length,
    sawmillCount: sawmills.length,
    pelletUnitCount: pelletUnits.filter((p) => p.include).length,
    closedPlantCount: closedPlants.length,
    locationStateCount: new Set(talukas.map((t) => t.state).filter(Boolean)).size,
  },
};

fs.writeFileSync(path.join(outDir, "dataset.json"), JSON.stringify(payload));
const bootstrap = {
  generatedAt: payload.generatedAt,
  product: payload.product,
  meta: payload.meta,
  controlDefaults: payload.controlDefaults,
};
fs.writeFileSync(path.join(outDir, "bootstrap.json"), JSON.stringify(bootstrap));
const mb = (fs.statSync(path.join(outDir, "dataset.json")).size / 1e6).toFixed(2);
console.log("Wrote public/data/dataset.json", payload.meta);
console.log("Wrote public/data/bootstrap.json");
console.log("Size MB", mb);
