import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import type { PlantDesign } from "./plantDesign";

/** CBG Plant Costing Model, 7 Dec 2026, sheets CC and CC_BL. */
const CBG = {
  dieselKgPerL: 2.68,
  gridKgPerKwh: 0.71,
  nitrogenKgPerKg: 4.29,
  collectionKmLimit: 200,
  loaderLPerTCbg: 12.430511447448376,
  napierDieselLPerTCbg: 3.9981323104916515,
  napierNitrogenKgPerTCbg: 30.77147748679363,
  napierIrrigationKwhPerTCbg: 130.0678573999977,
  methaneLoss: 0.0135,
  methanePurity: 0.97,
  methaneGwp: 28,
  burnFraction: 0.75,
  burnDryMatter: 0.85,
  burnCh4KgPerTDm: 2.7,
  burnN2oKgPerTDm: 0.07,
  n2oGwp: 265,
  landfillDoc: 0.14,
  landfillDocf: 0.5,
  landfillMcf: 1,
  landfillCh4Fraction: 0.5,
  landfillCapture: 0,
  landfillOxidation: 0.1,
  cbgNcvGjPerT: 50.5,
  cngEfTPerGj: 0.056,
  creditUsd: 10,
  usdInr: 94,
  handlingLoss: 0.1,
};

/** Gujarat Cienergy briquette workbook, 11 Oct 2026, sheet CC. */
const SBF = {
  briquetteGcv: 3400,
  pelletGcv: 3400,
  coalNcv: 4000,
  coalEfKgPerGj: 94.6,
  coalBoilerEff: 0.75,
  biomassBoilerEff: 0.7,
  kcalToGj: 0.0041868,
  gridKgPerKwh: 0.716,
  electricityShare: 1,
  transportKgPerTKm: 0.1,
  productKm: 50,
  leakage: 0.05,
  buffer: 0.1,
  creditInr: 800,
};

const COLLECTION_L_PER_T_CBG: Partial<Record<FeedId, number>> = {
  napier: 39.41878484323088,
  maize: 12.958996331136262,
  wheat: 12.958996331136262,
  mustard: 12.958996331136262,
  cotton: 12.958996331136262,
  paddy: 42.984007692857766,
  cane: 12.192422422401885,
  pressmud: 32.11210386810788,
  ofmsw: 33.914520681289495,
  soybean: 12.072336054961191,
};

const AVOIDANCE: Partial<Record<FeedId, { range: string; selected: number; source: string }>> = {
  napier: { range: "0.45–0.65", selected: 0.65, source: "UNFCCC CDM AM0089" },
  maize: { range: "0.95–1.20", selected: 1.2, source: "BEE CCTS residue burning" },
  wheat: { range: "0.95–1.20", selected: 1.2, source: "Dry-stalk figure used for maize stover" },
  mustard: { range: "0.95–1.20", selected: 1.2, source: "Dry-stalk figure used for maize stover" },
  cotton: { range: "0.95–1.20", selected: 1.2, source: "Dry-stalk figure used for maize stover" },
  paddy: { range: "1.25–1.45", selected: 1.45, source: "MNRE and SATAT stubble burning" },
  cane: { range: "0.85–1.10", selected: 1.1, source: "ICAR residue management" },
  pressmud: { range: "0.30–0.50", selected: 0.5, source: "SATAT methane capture" },
  ofmsw: { range: "0.70–1.10", selected: 1.1, source: "UNFCCC ACM0022" },
  soybean: { range: "0.90–1.15", selected: 1.15, source: "IPCC residue burning" },
};

const BURN_FEEDS = new Set<FeedId>(["paddy", "wheat", "maize", "mustard", "cotton", "cane", "soybean"]);
const LANDFILL_FEEDS = new Set<FeedId>(["pressmud", "ofmsw"]);

export type CarbonLine = {
  label: string;
  detail: string;
  tco2e: number;
};

export type CarbonFeedRow = {
  id: FeedId;
  label: string;
  tonnes: number;
  share: number;
  baseline: string;
  avoidance: string;
  avoidedT: number | null;
};

export type CarbonResult = {
  product: PlantDesign["product"];
  annualOutputT: number;
  outputUnit: string;
  baselineT: number;
  projectT: number;
  leakageT: number;
  netT: number;
  issuable: number;
  creditsPerT: number;
  priceInr: number;
  revenueInr: number;
  revenueAfterLossInr: number;
  projectLines: CarbonLine[];
  baselineLines: CarbonLine[];
  feeds: CarbonFeedRow[];
  notes: string[];
};

function feedBaseline(id: FeedId) {
  if (BURN_FEEDS.has(id)) return "Open burning";
  if (LANDFILL_FEEDS.has(id)) return "Landfill decay";
  return "CNG displacement";
}

function cbgCarbon(design: PlantDesign, radiusKm: number): CarbonResult {
  const annual = Math.max(0, design.annualOutputT);
  const feeds = design.mix.map((line) => {
    const tonnes = line.useKtpa * 1000;
    const norm = AVOIDANCE[line.id];
    return {
      id: line.id,
      label: line.label,
      tonnes,
      share: line.share,
      baseline: feedBaseline(line.id),
      avoidance: norm ? `${norm.range} · ${norm.selected.toFixed(2)}` : "—",
      avoidedT: norm ? tonnes * norm.selected : null,
    };
  });

  const projectLines: CarbonLine[] = [];
  if (radiusKm >= CBG.collectionKmLimit) {
    const collectionT = feeds.reduce((sum, row) => {
      const litres = COLLECTION_L_PER_T_CBG[row.id] ?? 0;
      return sum + (litres * CBG.dieselKgPerL * row.share * annual) / 1000;
    }, 0);
    projectLines.push({
      label: "Feedstock collection",
      detail: `${radiusKm} km collection, diesel at ${CBG.dieselKgPerL} kg CO2e/L`,
      tco2e: collectionT,
    });
  } else {
    projectLines.push({
      label: "Feedstock collection",
      detail: `Sheet counts collection diesel only from ${CBG.collectionKmLimit} km. This catchment is ${radiusKm} km.`,
      tco2e: 0,
    });
  }

  const electricityKwh = Math.max(0, design.dailyKwh) * design.operatingDays;
  projectLines.push({
    label: "Plant electricity",
    detail: `${Math.round(electricityKwh).toLocaleString("en-IN")} kWh · ${CBG.gridKgPerKwh} kg CO2e/kWh`,
    tco2e: (electricityKwh * CBG.gridKgPerKwh) / 1000,
  });

  const loaderL = CBG.loaderLPerTCbg * annual;
  projectLines.push({
    label: "Raw-material movement",
    detail: `${CBG.loaderLPerTCbg.toFixed(1)} L diesel per t CBG`,
    tco2e: (loaderL * CBG.dieselKgPerL) / 1000,
  });

  projectLines.push({
    label: "CBG transport",
    detail: "Cascade diesel on the costing sheet is zero for this case.",
    tco2e: 0,
  });

  const napierShare = design.mix.filter((line) => line.id === "napier").reduce((sum, line) => sum + line.share, 0);
  if (napierShare > 0) {
    projectLines.push({
      label: "Napier farm diesel",
      detail: `${CBG.napierDieselLPerTCbg.toFixed(2)} L per t CBG · ${(napierShare * 100).toFixed(0)}% of output`,
      tco2e: (CBG.napierDieselLPerTCbg * CBG.dieselKgPerL * napierShare * annual) / 1000,
    });
    projectLines.push({
      label: "Napier nitrogen",
      detail: `${CBG.napierNitrogenKgPerTCbg.toFixed(2)} kg N per t CBG · ${CBG.nitrogenKgPerKg} kg CO2e/kg N`,
      tco2e: (CBG.napierNitrogenKgPerTCbg * CBG.nitrogenKgPerKg * napierShare * annual) / 1000,
    });
    projectLines.push({
      label: "Napier irrigation",
      detail: `${CBG.napierIrrigationKwhPerTCbg.toFixed(1)} kWh per t CBG`,
      tco2e: (CBG.napierIrrigationKwhPerTCbg * CBG.gridKgPerKwh * napierShare * annual) / 1000,
    });
  }

  const projectT = projectLines.reduce((sum, line) => sum + line.tco2e, 0);
  const leakageKgPerT = CBG.methaneLoss * CBG.methanePurity * CBG.methanePurity * CBG.methaneGwp * 1000;
  const leakageT = (leakageKgPerT * annual) / 1000;

  const burnT = feeds.filter((row) => BURN_FEEDS.has(row.id)).reduce((sum, row) => sum + row.tonnes, 0);
  const landfillT = feeds.filter((row) => LANDFILL_FEEDS.has(row.id)).reduce((sum, row) => sum + row.tonnes, 0);
  const burnCh4 =
    (burnT * CBG.burnFraction * CBG.burnDryMatter * CBG.burnCh4KgPerTDm * CBG.methaneGwp) / 1000;
  const burnN2o =
    (burnT * CBG.burnFraction * CBG.burnDryMatter * CBG.burnN2oKgPerTDm * CBG.n2oGwp) / 1000;
  const landfillCh4 =
    landfillT *
    CBG.landfillDoc *
    CBG.landfillDocf *
    CBG.landfillMcf *
    CBG.landfillCh4Fraction *
    (16 / 12) *
    (1 - CBG.landfillOxidation) *
    (1 - CBG.landfillCapture);
  const landfillBaseline = landfillCh4 * CBG.methaneGwp;
  const transportBaseline = annual * CBG.cbgNcvGjPerT * CBG.cngEfTPerGj;

  const baselineLines: CarbonLine[] = [
    {
      label: "Open-burning methane",
      detail: `${Math.round(burnT).toLocaleString("en-IN")} t residue · 75% burned · 85% dry matter`,
      tco2e: burnCh4,
    },
    {
      label: "Open-burning nitrous oxide",
      detail: "0.07 kg N2O per t dry matter · GWP 265",
      tco2e: burnN2o,
    },
    {
      label: "Landfill methane",
      detail: `${Math.round(landfillT).toLocaleString("en-IN")} t press mud and organic MSW`,
      tco2e: landfillBaseline,
    },
    {
      label: "CNG displaced by CBG",
      detail: `${CBG.cbgNcvGjPerT} GJ/t · ${CBG.cngEfTPerGj} t CO2e/GJ`,
      tco2e: transportBaseline,
    },
  ];
  const baselineT = baselineLines.reduce((sum, line) => sum + line.tco2e, 0);
  const netT = baselineT - projectT - leakageT;
  const priceInr = CBG.creditUsd * CBG.usdInr;
  const revenueInr = netT * priceInr;

  return {
    product: "cbg",
    annualOutputT: annual,
    outputUnit: "t CBG",
    baselineT,
    projectT,
    leakageT,
    netT,
    issuable: netT,
    creditsPerT: annual > 0 ? netT / annual : 0,
    priceInr,
    revenueInr,
    revenueAfterLossInr: revenueInr * (1 - CBG.handlingLoss),
    projectLines,
    baselineLines,
    feeds,
    notes: [
      "The costing sheet reference case burns paddy straw, cane trash, and soya trash. Crop residues in this mix use those same open-burning factors.",
      "Wheat, mustard, and cotton use the maize-stover collection and avoidance figures. The costing sheet does not name those three feeds.",
      "Methane leakage follows the sheet: 1.35% compression loss, 97% purity applied twice, GWP 28.",
      "Credit price is $10/t at ₹94, before the sheet's 10% handling loss. Finance still leaves carbon-credit revenue at zero.",
    ],
  };
}

function sbfCarbon(design: PlantDesign, radiusKm: number): CarbonResult {
  const annual = Math.max(0, design.annualOutputT);
  const gcv = design.product === "pellet" ? SBF.pelletGcv : SBF.briquetteGcv;
  const hours = design.hoursPerDay * design.operatingDays;
  const kwhPerHour = design.hoursPerDay > 0 ? design.dailyKwh / design.hoursPerDay : 0;
  const energyGj = annual * gcv * SBF.kcalToGj;
  const usefulGj = energyGj * SBF.biomassBoilerEff;
  const coalT = usefulGj / (SBF.coalNcv * SBF.kcalToGj * SBF.coalBoilerEff);
  const baselineT = (coalT * SBF.coalNcv * SBF.kcalToGj * SBF.coalEfKgPerGj) / 1000;
  const electricityKwh = kwhPerHour * hours * SBF.electricityShare;
  const electricityT = (electricityKwh * SBF.gridKgPerKwh) / 1000;
  const rawT = (design.annualFeedT * radiusKm * SBF.transportKgPerTKm) / 1000;
  const productT = (annual * SBF.productKm * SBF.transportKgPerTKm) / 1000;
  const projectLines: CarbonLine[] = [
    {
      label: "Plant electricity",
      detail: `${Math.round(kwhPerHour).toLocaleString("en-IN")} kWh/h excluding dryer · ${Math.round(hours).toLocaleString("en-IN")} h · 0.716 kg CO2/kWh`,
      tco2e: electricityT,
    },
    {
      label: "Raw-material transport",
      detail: `${radiusKm} km catchment · ${SBF.transportKgPerTKm} kg CO2e/t-km`,
      tco2e: rawT,
    },
    {
      label: "Product transport",
      detail: `${SBF.productKm} km · ${SBF.transportKgPerTKm} kg CO2e/t-km`,
      tco2e: productT,
    },
  ];
  const projectT = electricityT + rawT + productT;
  const grossT = Math.max(0, baselineT - projectT);
  const leakageT = grossT * SBF.leakage;
  const netT = Math.max(0, grossT - leakageT);
  const issuable = netT * (1 - SBF.buffer);
  const revenueInr = issuable * SBF.creditInr;

  return {
    product: design.product,
    annualOutputT: annual,
    outputUnit: design.product === "pellet" ? "t pellets" : "t briquettes",
    baselineT,
    projectT,
    leakageT,
    netT,
    issuable,
    creditsPerT: annual > 0 ? issuable / annual : 0,
    priceInr: SBF.creditInr,
    revenueInr,
    revenueAfterLossInr: revenueInr,
    projectLines,
    baselineLines: [
      {
        label: "Coal displaced",
        detail: `${gcv.toLocaleString("en-IN")} kcal/kg · coal ${SBF.coalNcv.toLocaleString("en-IN")} kcal/kg · 94.6 kg CO2/GJ`,
        tco2e: baselineT,
      },
    ],
    feeds: design.mix.map((line) => ({
      id: line.id,
      label: line.label || FEED_BY_ID[line.id].label,
      tonnes: line.useKtpa * 1000,
      share: line.share,
      baseline: "Coal displacement",
      avoidance: "—",
      avoidedT: null,
    })),
    notes: [
      "Baseline fuel is coal. GCV is 3,400 kcal/kg, coal emission factor 94.6 kg CO2/GJ, and grid factor 0.716 kg CO2/kWh.",
      "Leakage is 5% of gross reductions. Issuable credits keep a further 10% buffer.",
      "Credit price is ₹800/tCO2e. The five-year outlook on the sheet holds annual output flat.",
      "Finance still leaves carbon-credit revenue outside the plant case.",
    ],
  };
}

export function carbonForPlant(design: PlantDesign, radiusKm: number): CarbonResult {
  return design.product === "cbg" ? cbgCarbon(design, radiusKm) : sbfCarbon(design, radiusKm);
}
