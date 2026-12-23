import { catchmentFeedPool } from "./districtFeed";
import type { CatchmentMapImage } from "./catchmentMap";
import type { DocBlock } from "./docxExport";
import { FEED_BY_ID } from "./feedCatalog";
import { buildGasCatchment } from "./gasCatchment";
import { buildLocationCatchment, type LocationCatchment } from "./locationCatchment";
import { defaultMix, designPlant, type MixLine, type PlantDesign } from "./plantDesign";
import { financePlant, type FinanceResult } from "./plantFinance";
import type { InventoryConfig } from "./plantInventory";
import { loadPlantCase } from "./plantCase";
import { siteKey, type SelectedSite } from "./SiteContext";
import type { ControlParams, Dataset, District } from "./types";
import { fmt, fmtCr } from "./utils";

export type DprLive = {
  ndviMean?: number | null;
  soilMoisture?: number | null;
  tempC?: number | null;
  weather?: string | null;
};

type CaseRow = {
  targetTpd: number;
  design: PlantDesign;
  plain: FinanceResult;
  supported: FinanceResult;
};

const DPR_INDEX: { no: string; text: string }[] = [
  { no: "A.", text: "Technical and Commercial" },
  { no: "1.", text: "Executive Summary" },
  { no: "2.", text: "Introduction" },
  { no: "3.", text: "Details regarding plant CBG production capacity" },
  {
    no: "4.",
    text: "Predominant feedstock, procurement procedure for feedstock (supply contracts etc.)",
  },
  {
    no: "5.",
    text: "Technology description: Description of main Plant Equipment, Auxiliary Equipment and systems with technical specifications; Description of Plant Electrical System; Plant Instrumentation and Control system",
  },
  { no: "6.", text: "Project Schematics and Drawings" },
  { no: "7.", text: "Project implementation: Execution and management plan; EPC plan" },
  { no: "8.", text: "Plant layout, land area requirement & existing infrastructure facilities" },
  { no: "9.", text: "Operation & Maintenance set up" },
  {
    no: "10.",
    text: "Environment impact protection management (Government regulation and clearance required), if applicable",
  },
  {
    no: "11.",
    text: "Project cost estimate (site development, civil works, plant machinery, roads & building, water supply & public health, electrical works, fire protection system, office equipment, furniture & automation etc.)",
  },
  { no: "12.", text: "Cost of generation, financial analysis and Techno economic feasibility" },
  { no: "13.", text: "Risk and sensitivity analysis" },
];

function cr(lakh: number) {
  return `INR ${fmtCr(lakh)} Cr`;
}

function inr(value: number, digits = 1) {
  return `INR ${fmt(value, digits)}`;
}

function years(value: number | null) {
  return value == null ? "—" : `${fmt(value, 1)} years`;
}

function demandTpd(value: number | null | undefined) {
  return value != null && value > 0 ? `${fmt(value, 1)} TPD` : "not listed";
}

function pct(value: number | null) {
  return value == null ? "—" : `${fmt(value * 100, 1)}%`;
}

/** Screening IRR on ten equal EBITDA receipts. Tax, debt, and IDC are outside this figure. */
function screeningIrr(capexLakh: number, ebitdaLakh: number) {
  if (!(capexLakh > 0) || !(ebitdaLakh > 0)) return null;
  let rate = 0.12;
  for (let i = 0; i < 40; i++) {
    let npv = -capexLakh;
    let derivative = 0;
    for (let year = 1; year <= 10; year++) {
      const denom = (1 + rate) ** year;
      npv += ebitdaLakh / denom;
      derivative -= (year * ebitdaLakh) / ((1 + rate) ** (year + 1));
    }
    if (Math.abs(derivative) < 1e-9) break;
    const next = rate - npv / derivative;
    if (!Number.isFinite(next) || next <= -0.99) return null;
    if (Math.abs(next - rate) < 1e-7) return next;
    rate = next;
  }
  return rate;
}

function balance(design: PlantDesign, label: string) {
  return design.balance.find((row) => row.label === label)?.value || "—";
}

function financeCase(design: PlantDesign, district: District, inv: InventoryConfig, subsidy: boolean) {
  return financePlant({
    design,
    state: district.state,
    stateCode: district.stateCode,
    govSupport: district.govSupport,
    inv,
    centralSubsidy: subsidy,
    stateSubsidy: subsidy,
  });
}

function sizeCase(
  mix: MixLine[],
  inv: InventoryConfig,
  district: District,
  targetTpd: number
): CaseRow | null {
  if (!mix.length) return null;
  const design = designPlant({
    product: "cbg",
    mix,
    inv,
    targetOutputTpd: targetTpd,
    stateCode: district.stateCode,
  });
  return {
    targetTpd,
    design,
    plain: financeCase(design, district, inv, false),
    supported: financeCase(design, district, inv, true),
  };
}

function districtFeedRows(catchment: LocationCatchment) {
  const groups = new Map<
    string,
    { district: string; state: string; minKm: number; maxKm: number; rice: number; maize: number; wheat: number; cotton: number; cane: number }
  >();
  for (const taluka of catchment.talukas) {
    const key = `${taluka.state || ""}|${taluka.district || ""}`;
    const row = groups.get(key) || {
      district: taluka.district || "—",
      state: taluka.state || "—",
      minKm: taluka.distanceKm,
      maxKm: taluka.distanceKm,
      rice: 0,
      maize: 0,
      wheat: 0,
      cotton: 0,
      cane: 0,
    };
    row.minKm = Math.min(row.minKm, taluka.distanceKm);
    row.maxKm = Math.max(row.maxKm, taluka.distanceKm);
    row.rice += (taluka.riceT || 0) / 1000;
    row.maize += (taluka.maizeT || 0) / 1000;
    row.wheat += (taluka.wheatT || 0) / 1000;
    row.cotton += (taluka.cottonT || 0) / 1000;
    row.cane += (taluka.sugarcaneT || 0) / 1000;
    groups.set(key, row);
  }
  return [...groups.values()].sort((a, b) => a.minKm - b.minKm);
}

function unitEconomics(finance: FinanceResult, design: PlantDesign) {
  const kg = design.annualOutputT * 1000;
  const perKg = (lakh: number) => (kg > 0 ? (lakh * 1e5) / kg : 0);
  return {
    revenueKg: perKg(finance.revenueLakh),
    opexKg: perKg(finance.opexLakh),
    ebitdaKg: perKg(finance.ebitdaLakh),
    feedKg: design.annualOutputT > 0 ? (finance.feedstockLakh * 1e5) / (design.annualFeedT * 1000) : 0,
    feedNorm: design.annualOutputT > 0 ? design.annualFeedT / design.annualOutputT : 0,
    powerNorm: kg > 0 ? (design.dailyKwh * design.operatingDays) / kg : 0,
  };
}

export function buildCbgDpr(opts: {
  data: Dataset;
  params: ControlParams;
  site: SelectedSite;
  district: District;
  pin?: string;
  inv: InventoryConfig;
  live?: DprLive | null;
  map?: CatchmentMapImage | null;
}): { filename: string; blocks: DocBlock[] } {
  const { data, params, site, district, inv, map } = opts;
  const mapBlock = (alt: string): DocBlock | null =>
    map
      ? {
          kind: "image",
          key: "catchment-map",
          bytes: map.bytes,
          width: map.width,
          height: map.height,
          alt,
        }
      : null;
  const catchment = buildLocationCatchment({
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
    mode: "cbg",
    live: opts.live,
  });
  const pool = catchmentFeedPool(catchment, inv);
  const saved = loadPlantCase();
  const key = siteKey(site);
  const savedHere = saved?.siteKey === key && saved.product === "cbg" && saved.mix.length > 0;
  const mix = savedHere && saved ? saved.mix : defaultMix(pool, "cbg");
  const targetTpd = savedHere && saved?.targetOutputTpd ? saved.targetOutputTpd : 10;
  const base = sizeCase(mix, inv, district, targetTpd);
  const gas = buildGasCatchment(district, data.gas || [], catchment.districtsHit);
  const homeGa = gas.home[0]?.ga;
  const feeds = districtFeedRows(catchment);
  const primary = base
    ? [...base.design.mix].sort((a, b) => b.share - a.share).slice(0, 4)
    : [];
  const primaryLabel = primary.length
    ? primary.map((row) => `${row.label} ${fmt(row.share * 100, 0)}%`).join(", ")
    : "No CBG feed with surplus inside this radius";
  const annualFeedKt = base ? base.design.annualFeedT / 1000 : 0;
  const cover = annualFeedKt > 0 ? catchment.totalSurplusKtpa / annualFeedKt : 0;
  const place = `${site.label} · ${district.district}, ${district.state}`;

  const districtName = district.district || "the host district";
  const stateName = district.state || "the host state";
  const gaLine = homeGa
    ? `CGD GA ${homeGa.gaId || ""} (${homeGa.area || districtName}), with ${homeGa.entity || "the authorised CGD entity"} as the authorised entity`
    : `the host district of ${districtName}, where a CGD geographical area is not matched on this desk`;
  const feedNames = primary.length ? primary.map((row) => row.label).join(", ") : "the available catchment feeds";
  const design = base?.design;
  const plain = base?.plain;
  const supported = base?.supported;
  const unit = design && plain ? unitEconomics(plain, design) : null;
  const margin = plain && plain.revenueLakh > 0 ? plain.ebitdaLakh / plain.revenueLakh : null;

  const blocks: DocBlock[] = [{ kind: "title", text: "Compressed Biogas (CBG) Plant Feasibility Report" }];

  blocks.push({ kind: "h1", text: "Executive Summary" });
  if (design && plain && supported && unit) {
    blocks.push({
      kind: "rich",
      runs: [
        { text: "The proposed Compressed Biogas (CBG) manufacturing facility is designed with an estimated capacity of " },
        { text: `${fmt(design.outputTpd, 1)} TPD`, bold: true },
        { text: " and is located at " },
        { text: place, bold: true },
        { text: "." },
      ],
    });
    blocks.push({
      kind: "rich",
      runs: [
        { text: "The plant is designed to process locally available " },
        { text: "feedstock", bold: true },
        { text: ` (${feedNames}). Catchment surplus within ${site.radiusKm} km is ` },
        { text: `${fmt(catchment.totalSurplusKtpa, 0)} KTPA`, bold: true },
        { text: ` across ${catchment.talukas.length} talukas, about ${fmt(cover, 1)} times the annual feed of ${fmt(annualFeedKt, 1)} KTPA required for this case. This multi-feedstock basis is intended to provide operational flexibility and a hedge against seasonal supply.` },
      ],
    });
    blocks.push({
      kind: "rich",
      runs: [
        { text: "The project is situated in " },
        { text: gaLine, bold: true },
        { text: "." },
      ],
    });
    blocks.push({
      kind: "p",
      text: `Host-district gas demand is ${demandTpd(district.currentDemandTpd)} at present. Five-year demand is ${district.futureDemandTpd > 0 ? demandTpd(district.futureDemandTpd) : homeGa && homeGa.futureDemandTpd > 0 ? `${demandTpd(homeGa.futureDemandTpd)} on the home GA` : "not listed"}. The nearest pipeline is ${catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "not listed"}${district.pipelineName ? ` (${district.pipelineName})` : ""}. ${catchment.plants.length} CBG plants are recorded in the districts touched by the catchment.`,
    });
    blocks.push({
      kind: "p",
      text: `CBG offtake shall be taken up with the authorised CGD entity. The CBG price used in this assessment is ${inr(inv.cbgPricePerKg, 0)}/kg. Logistics from the plant to the CGD demand centre shall be confirmed with that entity and is not treated as a separate revenue line in this case.`,
    });
    blocks.push({
      kind: "p",
      text: `${design.route}. The sized configuration uses ${balance(design, "Digesters")}. Raw biogas shall be upgraded to CBG, compressed, and held in cascades for dispatch.`,
    });
    blocks.push({
      kind: "p",
      text: `The project economics shall also be read with the central and state capital subsidy, where the location qualifies. Carbon-credit revenue is not considered in this assessment.`,
    });
    blocks.push({
      kind: "p",
      text: `With the above outline, the estimated economics for the project (${fmt(design.outputTpd, 1)} TPD CBG output) are as follows:`,
    });
    blocks.push({
      kind: "table",
      look: "finance",
      headers: ["Sr", "Particulars", "UoM", "Unit Rate (INR)", "Norm (Unit/Kg CBG)", "INR/Kg CBG", "INR Cr./Year"],
      rows: [
        ["1", "Revenue", "", "", "", fmt(unit.revenueKg, 1), fmtCr(plain.revenueLakh)],
        ["1.1", "CBG Sales", "INR/Kg", fmt(inv.cbgPricePerKg, 0), "1", fmt(plain.productRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.productRevenueLakh)],
        ["1.2", "Solid Bio-Fertilizer Sales", "INR/Kg", fmt(inv.fomPricePerT / 1000, 2), fmt(design.annualOutputT > 0 ? (design.fomTpd * design.operatingDays) / design.annualOutputT : 0, 2), fmt(plain.fomRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.fomRevenueLakh)],
        ["1.3", "Estimated Carbon Credits", "INR/Kg", "—", "0", "0.0", "0.0"],
        ["2", "OPEX", "", "", "", fmt(unit.opexKg, 1), fmtCr(plain.opexLakh)],
        ["2.1", "Feedstock Cost", "INR/Kg Feed", fmt(plain.weightedPrice / 1000, 2), fmt(unit.feedNorm, 1), fmt(plain.feedstockLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.feedstockLakh)],
        ["2.2", "Electricity Cost", "INR/kWh", fmt(plain.powerTariff, 2), fmt(unit.powerNorm, 2), fmt(plain.powerLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.powerLakh)],
        ["2.3", "Direct Manpower Cost", "INR Cr p.a.", fmtCr(plain.labourLakh), "1", fmt(plain.labourLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.labourLakh)],
        ["2.4", "Plant O&M", "INR Cr p.a.", fmtCr(plain.rmLakh), "1", fmt(plain.rmLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.rmLakh)],
        ["3", "EBITDA", "", "", "", fmt(unit.ebitdaKg, 1), fmtCr(plain.ebitdaLakh)],
        ["4", "EBITDA Margin", "%", "", "", pct(margin), pct(margin)],
      ],
    });
    blocks.push({
      kind: "table",
      look: "finance",
      headers: ["Sr", "Particulars", "UoM", "Without incentives", "With central and state subsidy"],
      rows: [
        ["5", "Project Return without incentives", "", "", ""],
        ["5.1", "Total CAPEX", "INR Cr", fmtCr(plain.capexLakh), fmtCr(supported.netCapexLakh)],
        ["5.2", "Simple Payback", "Years", plain.paybackYears == null ? "—" : fmt(plain.paybackYears, 1), supported.paybackYears == null ? "—" : fmt(supported.paybackYears, 1)],
        ["5.3", "Screening IRR (10 years)", "%", pct(screeningIrr(plain.capexLakh, plain.ebitdaLakh)), pct(screeningIrr(supported.netCapexLakh, supported.ebitdaLakh))],
        ["6", "Project Return with incentives", "", "", ""],
        ["6.1", "Central subsidy", "INR Cr", "—", fmtCr(supported.centralSubsidyLakh)],
        ["6.2", "State subsidy", "INR Cr", "—", fmtCr(supported.stateSubsidyLakh)],
      ],
    });
    blocks.push({
      kind: "note",
      text: "1. Capex is stated without GST and without IDC.",
    });
    blocks.push({
      kind: "note",
      text: "2. Simple payback is capex divided by EBITDA. The screening IRR uses ten equal EBITDA receipts and leaves out tax, debt, and IDC.",
    });
    blocks.push({
      kind: "note",
      text: "3. Carbon-credit revenue is not considered currently in the assessment.",
    });
  } else {
    blocks.push({
      kind: "p",
      text: `No CBG feed with usable surplus was found within ${site.radiusKm} km of ${place}. The catchment radius shall be widened, or another location selected, before the plant case is sized.`,
    });
  }

  blocks.push({ kind: "pagebreak" });
  blocks.push({ kind: "h1", text: "Contents" });
  blocks.push({
    kind: "toc",
    items: DPR_INDEX.map((row) => ({
      text: `${row.no} ${row.text}`,
      indent: row.no !== "A.",
    })),
  });
  blocks.push({ kind: "pagebreak" });

  blocks.push({ kind: "h1", text: "1. Executive Summary" });
  blocks.push({
    kind: "p",
    text: design && plain
      ? `This section summarises the location case. The facility is sized at ${fmt(design.outputTpd, 1)} TPD. Project capex is ${cr(plain.capexLakh)} without subsidy and ${supported ? cr(supported.netCapexLakh) : "—"} after central and state subsidy. The detailed assessment follows the Appendix-II index above.`
      : "The executive summary cannot be completed until a CBG feed mix is available for this location.",
  });

  blocks.push({ kind: "h1", text: "2. Introduction" });
  blocks.push({
    kind: "rich",
    runs: [
      { text: "Project Brief: ", bold: true },
      {
        text: `This proposal outlines the development of a commercial grade Compressed Biogas (CBG) manufacturing facility at ${place}, with reference to the City Gas Distribution network and the agro-residue catchment within ${site.radiusKm} km of the selected point.`,
      },
    ],
  });
  blocks.push({ kind: "rich", runs: [{ text: "Highlights of the project are as follows:", bold: true }] });
  blocks.push({
    kind: "table",
    headers: ["Parameter", "Details"],
    rows: [
      ["Project", "CBG Manufacturing Plant"],
      ["Location", `${districtName} District, ${stateName}`],
      ["PIN / point", site.label],
      ["Coordinates", `${fmt(site.lat, 5)}, ${fmt(site.lon, 5)}`],
      ["Catchment", `${site.radiusKm} km · ${catchment.talukas.length} talukas · ${catchment.districtsHit.length} districts`],
      ["Installed Capacity", design ? `${fmt(design.outputTpd, 2)} TPD CBG` : "Not sized"],
      ["Configuration", design ? `${design.route}. ${balance(design, "Digesters")}` : "—"],
      ["Primary Feedstock", primaryLabel],
      ["Target Customers", homeGa?.entity || "CGD entity not matched for this district"],
      ["GA", homeGa ? `${homeGa.gaId || "—"} · ${homeGa.area || "—"}` : "Not matched"],
      ["Electricity Required", design ? `~${fmt(design.dailyKwh / 1000, 1)} MWh/day` : "—"],
      ["Connected Load", design ? `~${fmt(design.connectedKw / 1000, 2)} MW` : "—"],
      ["Fresh Water Required", design ? balance(design, "Fresh water") : "—"],
      ["Total CBG Production (TPA)", design ? `${fmt(design.annualOutputT, 0)} TPA over ${design.operatingDays} days` : "—"],
      ["Solid FOM Production (TPA)", design ? `${fmt(design.fomTpd * design.operatingDays, 0)} TPA` : "—"],
      ["Total Project Cost", plain ? `${cr(plain.capexLakh)} — without incentives` : "—"],
      ["Total Project Cost", supported ? `${cr(supported.netCapexLakh)} — with central and state subsidy` : "—"],
      ["Land", design ? `~${fmt(design.land.acres, 1)} acres` : "—"],
    ],
  });
  blocks.push({ kind: "h2", text: "Project Location:" });
  blocks.push({
    kind: "p",
    text: design
      ? `A ${fmt(design.outputTpd, 1)} TPD plant shall require about ${fmt(design.land.acres, 1)} acres of land. The land footprint shall cover feed reception and processing, the digestion train, raw-material storage, CBG cascade storage, digestate processing, fire buffer, roads, and admin buildings.`
      : "Land requirement shall be confirmed once the plant is sized.",
  });
  blocks.push({
    kind: "p",
    text: `The map below shows the selected point and the ${site.radiusKm} km catchment. The red pin marks the site. The green ring is the catchment radius. Green points are talukas inside that radius.`,
  });
  const introMap = mapBlock(`Catchment map for ${place}, ${site.radiusKm} km radius`);
  if (introMap) blocks.push(introMap);
  else {
    blocks.push({
      kind: "p",
      text: "The catchment map could not be drawn for this export. The coordinates and radius above still define the area.",
    });
  }

  blocks.push({ kind: "h1", text: "3. Details regarding plant CBG production capacity" });
  if (design) {
    blocks.push({
      kind: "p",
      text: `The plant is sized from the design CBG yield of each feed. Output is ${fmt(design.outputTpd, 2)} TPD, or ${fmt(design.annualOutputT, 0)} tonnes a year, over ${design.operatingDays} operating days. The capacity used here is ${fmt(targetTpd, 1)} TPD${savedHere ? ", taken from the saved Technology Selection case for this site" : ""}.`,
    });
    blocks.push({
      kind: "table",
      headers: ["Item", "Value", "Basis"],
      rows: design.balance.map((row) => [row.label, row.value, row.basis]),
    });
    blocks.push({
      kind: "table",
      headers: ["Feedstock", "Use KTPA", "Intake TPD", "Share", "Design yield kg CBG/t"],
      rows: design.mix.map((row) => [
        row.label,
        fmt(row.useKtpa, 2),
        fmt(row.tpd, 2),
        `${fmt(row.share * 100, 0)}%`,
        fmt((FEED_BY_ID[row.id]?.plantCbgTPerT || 0) * 1000, 1),
      ]),
    });
  } else {
    blocks.push({ kind: "p", text: "Production capacity is not sized, because the catchment has no usable CBG feed." });
  }

  blocks.push({
    kind: "h1",
    text: "4. Predominant feedstock, procurement procedure for feedstock (supply contracts etc.)",
  });
  blocks.push({
    kind: "p",
    text: `The plant is designed for intake of more than one feedstock, which shall provide operational advantage and a hedge against supply and price risk. Crop and other biomass inside ${site.radiusKm} km total ${fmt(catchment.totalSurplusKtpa, 0)} KTPA surplus. The leading residue is ${catchment.topCrop ? `${catchment.topCrop.label}, ${fmt(catchment.topCrop.ktpa, 1)} KTPA` : "not identified"}.`,
  });
  blocks.push({ kind: "p", text: "Key feedstock streams for the CBG plant are as follows:" });
  blocks.push({
    kind: "table",
    headers: ["Feedstock", "Est. Availability (KTPA)", "Share of catchment"],
    rows: catchment.crops.map((crop) => [crop.label, fmt(crop.ktpa, 1), `${fmt(crop.share * 100, 0)}%`]),
  });
  blocks.push({
    kind: "table",
    headers: ["Other biomass", "KTPA", "Note"],
    rows: [
      ["Press mud", fmt(pool.find((row) => row.id === "pressmud")?.availableKtpa || 0, 1), `${catchment.mills.length} sugar mills in touched districts`],
      ["Organic MSW", fmt(pool.find((row) => row.id === "ofmsw")?.availableKtpa || 0, 1), "MSW × organic fraction × collection"],
      ["Napier grass", fmt(catchment.napierKtpa, 1), "Catchment Napier estimate"],
      ["Sawdust", fmt(catchment.sawdustKtpa, 1), `${catchment.sawmills.length} sawmills`],
      ["Bagasse", fmt(catchment.bagasseKtpa, 1), "Sugar-mill bagasse"],
    ],
  });
  blocks.push({
    kind: "p",
    text: `Key agro-residues available within ${site.radiusKm} km of the plant are as follows:`,
  });
  blocks.push({
    kind: "table",
    headers: ["District", "State", "Distance to Plant (Km)", "Paddy Straw (KTPA)", "Maize Stover (KTPA)", "Wheat Straw (KTPA)", "Cotton Stalk (KTPA)", "Cane (KTPA)"],
    rows: [
      ...feeds.map((row) => [
        row.district,
        row.state,
        `${fmt(row.minKm, 0)}-${fmt(row.maxKm, 0)}`,
        fmt(row.rice, 1),
        fmt(row.maize, 1),
        fmt(row.wheat, 1),
        fmt(row.cotton, 1),
        fmt(row.cane, 1),
      ]),
      [
        "Total",
        "",
        `<${site.radiusKm} km`,
        fmt(feeds.reduce((sum, row) => sum + row.rice, 0), 1),
        fmt(feeds.reduce((sum, row) => sum + row.maize, 0), 1),
        fmt(feeds.reduce((sum, row) => sum + row.wheat, 0), 1),
        fmt(feeds.reduce((sum, row) => sum + row.cotton, 0), 1),
        fmt(feeds.reduce((sum, row) => sum + row.cane, 0), 1),
      ],
    ],
  });
  blocks.push({
    kind: "p",
    text: annualFeedKt > 0
      ? `Plant feedstock requirement for this configuration is ${fmt(annualFeedKt, 1)} KTPA, against catchment surplus of ${fmt(catchment.totalSurplusKtpa, 0)} KTPA.`
      : "Plant feedstock requirement shall be stated once the mix is sized.",
  });
  blocks.push({ kind: "h2", text: "Procurement procedure" });
  blocks.push({
    kind: "p",
    text: "Straw and stalk shall be secured through seasonal purchase, baling or loose collection, and storage through the operating year. Press mud and other wet feeds depend on mill supply and shall be covered by a supply arrangement with the mill. Napier grass needs a cultivation lead time and land near the plant, on captive land or by contract with local farmers. Supply contracts, BMP tests, and delivered-price quotations are the next procurement steps.",
  });
  if (plain) {
    blocks.push({
      kind: "table",
      headers: ["Feed", "Tonnes/year", "INR/t", "INR Cr./Year"],
      rows: plain.lines.map((line) => [line.label, fmt(line.tonnes, 0), fmt(line.price, 0), fmtCr(line.costLakh)]),
    });
    blocks.push({
      kind: "p",
      text: `The weighted feed price is ${inr(plain.weightedPrice, 0)}/t. ${plain.pricePass ? "This is within the price cutoff used for the case." : "This is above the price cutoff used for the case."}`,
    });
  }
  if (catchment.plants.length) {
    blocks.push({
      kind: "p",
      text: "Existing CBG plants in the districts touched by the catchment are listed below. Their feed requirement shall be kept in view while firming the supply plan.",
    });
    blocks.push({
      kind: "table",
      headers: ["CBG plant", "Status", "District", "TPD"],
      rows: catchment.plants.slice(0, 25).map((plant) => [
        plant.plantName || plant.entityName || "Plant",
        plant.status || "—",
        plant.viaDistrict || plant.district || "—",
        fmt(plant.capacityTpd, 1),
      ]),
    });
  }

  blocks.push({ kind: "h1", text: "5. Technology description" });
  blocks.push({
    kind: "h2",
    text: "Description of main Plant Equipment, Auxiliary Equipment and systems with technical specifications",
  });
  blocks.push({
    kind: "p",
    text: design
      ? `${design.route}. Feed preparation, digestion, biogas upgrading, cascade storage, digestate separation, and FOM handling shall be installed to the counts and duties below.`
      : "Equipment shall be specified once a CBG feed mix is available.",
  });
  if (design) {
    blocks.push({
      kind: "table",
      headers: ["Section", "Machine", "Count", "Duty", "Rated", "Motor kW", "INR Cr"],
      rows: design.machines.map((machine) => [
        machine.section,
        machine.name,
        String(machine.count),
        machine.duty,
        `${fmt(machine.ratedCapacity, 1)} ${machine.unit}`,
        fmt(machine.motorKwTotal, 1),
        fmtCr(machine.costLakh),
      ]),
    });
    blocks.push({
      kind: "table",
      headers: ["Tank", "Section", "Count", "Volume m³", "Diameter m", "Height m"],
      rows: design.tanks.map((tank) => [
        tank.name,
        tank.section,
        String(tank.count),
        fmt(tank.volumeM3, 0),
        tank.diameterM != null ? fmt(tank.diameterM, 1) : "—",
        tank.heightM != null ? fmt(tank.heightM, 1) : "—",
      ]),
    });
  }
  blocks.push({ kind: "h2", text: "Description of Plant Electrical System" });
  blocks.push({
    kind: "p",
    text: design
      ? `Connected load is ${fmt(design.connectedKw, 0)} kW. Running load is ${fmt(design.runningKw, 0)} kW. Daily energy is ${fmt(design.dailyKwh, 0)} kWh. The electrical package includes the transformer, MCC, cabling, and DG set. The power tariff used in the economics is ${inr(inv.powerTariff, 2)}/kWh. Grid power is the base case. Any solar contribution shall be assessed on the plot.`
      : "Electrical load shall be stated once the plant is sized.",
  });
  blocks.push({ kind: "h2", text: "Plant Instrumentation and Control system" });
  blocks.push({
    kind: "p",
    text: "The electrical package includes SCADA with the transformer and MCC. Instrument lists, interlocks, gas detection, and the flare sequence shall be issued by the technology vendor.",
  });

  blocks.push({ kind: "h1", text: "6. Project Schematics and Drawings" });
  blocks.push({
    kind: "p",
    text: "The reference plant configuration comprises Mechanized Feed Preparation / Pre-Treatment → CSTR Digestion → Biogas Purification / Upgrading → CBG Compression → CBG Storage / Dispatch, supported by automated controls, gas safety systems, flare, and pressure protection.",
  });
  blocks.push({ kind: "p", text: "Feeding and Pre-treatment Line" });
  blocks.push({ kind: "p", text: "Hot-water Re-circulation Line" });
  blocks.push({ kind: "p", text: "Raw biogas / CBG Line" });
  blocks.push({ kind: "p", text: "Digestate / Permeate Re-circulation Line" });
  blocks.push({ kind: "p", text: "FOM Line" });
  blocks.push({
    kind: "p",
    text: "Plot plans, P&IDs, and vendor drawings shall be added when the technology package is selected. The mass balance used for sizing is set out below.",
  });
  if (design) {
    blocks.push({
      kind: "table",
      headers: ["Stream", "Value"],
      rows: design.balance.map((row) => [row.label, row.value]),
    });
  }

  blocks.push({ kind: "h1", text: "7. Project implementation" });
  blocks.push({ kind: "h2", text: "Execution and management plan" });
  blocks.push({
    kind: "p",
    text: "Execution shall cover land and site preparation, pretreatment, digesters, solid-liquid separation, upgrading, cascades, electrical works, civil works, support services, engineering, and commissioning. A dated schedule shall be prepared with the EPC contractor.",
  });
  blocks.push({ kind: "h2", text: "EPC plan" });
  if (design) {
    blocks.push({
      kind: "table",
      headers: ["Package", "Count", "Quantity"],
      rows: design.capexLines.map((line) => [line.section, line.count, line.quantity]),
    });
  }
  blocks.push({
    kind: "p",
    text: "Vendor selection, guarantees, and the EPC contract shall follow quotations against the machine list and package quantities above.",
  });

  blocks.push({
    kind: "h1",
    text: "8. Plant layout, land area requirement & existing infrastructure facilities",
  });
  blocks.push({
    kind: "p",
    text: `The existing area around the site is the ${site.radiusKm} km catchment shown on the map. A surveyed plot plan shall be prepared after the land parcel is identified.`,
  });
  const areaMap = mapBlock(`Area map with ${site.radiusKm} km catchment around ${place}`);
  if (areaMap) blocks.push(areaMap);
  if (design) {
    blocks.push({
      kind: "p",
      text: `Land for the sized CBG plant is ${fmt(design.land.acres, 1)} acres (${fmt(design.land.totalM2, 0)} m², ${fmt(design.land.hectares, 2)} ha).`,
    });
    blocks.push({
      kind: "table",
      headers: ["Land line", "Basis", "Area m²"],
      rows: design.land.lines.map((line) => [line.section, line.basis, fmt(line.areaM2, 0)]),
    });
  }
  blocks.push({
    kind: "table",
    headers: ["Infrastructure", "Value"],
    rows: [
      ["Nearest pipeline", catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 1)} km` : "Not listed"],
      ["Pipeline", district.pipelineName || district.pipelineType || "Not listed"],
      ["Pipeline capacity", district.pipelineMmscmd != null ? `${fmt(district.pipelineMmscmd, 2)} MMSCMD` : "Not listed"],
      ["Sugar mills in touched districts", String(catchment.mills.length)],
      ["Sawmills in touched districts", String(catchment.sawmills.length)],
      ["CNG stations, host district", fmt(district.cngStations, 0)],
      ["PNG households, host district", fmt(district.pngHh, 0)],
      ["Existing CBG plants, host district", `${district.plantCount} plants · ${fmt(district.capacityTpd, 1)} TPD`],
    ],
  });
  blocks.push({
    kind: "p",
    text: "Roads, water source, grid connection, and spare buildings on the selected plot shall be confirmed by a site visit. The land figure is the planning area for this output.",
  });

  blocks.push({ kind: "h1", text: "9. Operation & Maintenance set up" });
  blocks.push({
    kind: "p",
    text: design
      ? `The plant shall operate ${design.operatingDays} days a year and ${design.hoursPerDay} hours a day. Direct manpower cost is ${plain ? cr(plain.labourLakh) : "—"} a year. Plant O&M is ${plain ? cr(plain.rmLakh) : "—"} a year.`
      : "The operating plan shall be stated once the plant is sized.",
  });
  blocks.push({
    kind: "table",
    headers: ["Item", "Value"],
    rows: [
      ["Operating days", design ? String(design.operatingDays) : "—"],
      ["Hours per day", design ? String(design.hoursPerDay) : "—"],
      ["Raw material storage", `${inv.rawStorageDays} days`],
      ["Finished storage", `${inv.finishedStorageDays} days`],
      ["Labour", plain ? `${cr(plain.labourLakh)} / year` : "—"],
      ["Repairs and maintenance", plain ? `${cr(plain.rmLakh)} / year` : "—"],
      ["Power", plain ? `${cr(plain.powerLakh)} / year` : "—"],
    ],
  });

  blocks.push({
    kind: "h1",
    text: "10. Environment impact protection management (Government regulation and clearance required), if applicable",
  });
  blocks.push({
    kind: "p",
    text: "Consent to establish, consent to operate, and any environmental clearance depend on the plot and the state rules. Clearance status shall be recorded after the site is identified. The location assessment records cultivation conditions and the residue that the CBG plant would divert from the catchment.",
  });
  blocks.push({
    kind: "table",
    headers: ["Signal", "Value"],
    rows: [
      ["NDVI mean", opts.live?.ndviMean != null ? fmt(opts.live.ndviMean, 2) : "—"],
      ["Soil moisture", opts.live?.soilMoisture != null ? fmt(opts.live.soilMoisture, 3) : "—"],
      ["Temperature", opts.live?.tempC != null ? `${fmt(opts.live.tempC, 1)} °C` : "—"],
      ["Weather", opts.live?.weather || "—"],
      ["Catchment surplus", `${fmt(catchment.totalSurplusKtpa, 0)} KTPA`],
      ["Crop production", `${fmt(catchment.cropProductionKtpa, 0)} KTPA`],
      ["Cultivation factor", catchment.caps.factors.find((factor) => factor.id === "cultivation")?.headline || "—"],
      ["State support", district.govSupport || "Not rated"],
    ],
  });
  for (const factor of catchment.caps.factors) {
    blocks.push({
      kind: "p",
      text: `${factor.letter} · ${factor.label}: ${factor.headline}. ${factor.detail}`,
    });
  }

  blocks.push({
    kind: "h1",
    text: "11. Project cost estimate (site development, civil works, plant machinery, roads & building, water supply & public health, electrical works, fire protection system, office equipment, furniture & automation etc.)",
  });
  blocks.push({
    kind: "p",
    text: "The estimate covers site development, civil works, plant machinery, electrical works, fire protection, and the other packages in the CBG costing basis. Figures are plant packages without GST, in crores.",
  });
  if (design && plain) {
    blocks.push({
      kind: "table",
      headers: ["Sr", "Particulars", "Count", "Quantity", "INR Cr."],
      rows: [
        ...design.capexLines.map((line, index) => [
          String(index + 1),
          line.section,
          line.count,
          line.quantity,
          fmtCr(line.costLakh),
        ]),
        [String(design.capexLines.length + 1), "Total CAPEX (excl. IDC)", "—", "Plant packages, without GST", fmtCr(plain.capexLakh)],
      ],
    });
    blocks.push({
      kind: "p",
      text: `Equipment is ${cr(plain.machineLakh)}. The civil and land portion carried in the package split is ${cr(plain.civilLakh)}. IDC is not included in this estimate.`,
    });
  }

  blocks.push({
    kind: "h1",
    text: "12. Cost of generation, financial analysis and Techno economic feasibility",
  });
  if (design && plain && supported && unit) {
    blocks.push({
      kind: "p",
      text: `Plant economics have been worked out on the feedstock prices in Inventory & Setting. The CBG price is ${inr(inv.cbgPricePerKg, 0)}/kg. The case below is for the ${fmt(design.outputTpd, 1)} TPD configuration.`,
    });
    blocks.push({
      kind: "table",
      look: "finance",
      headers: ["Sr", "Particulars", "UoM", "Unit Rate (INR)", "Norm (Unit/Kg CBG)", "INR/Kg CBG", "INR Cr./Year"],
      rows: [
        ["1", "Revenue", "", "", "", fmt(unit.revenueKg, 1), fmtCr(plain.revenueLakh)],
        ["1.1", "CBG Sales", "INR/Kg", fmt(inv.cbgPricePerKg, 0), "1", fmt(plain.productRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.productRevenueLakh)],
        ["1.2", "Solid Bio-Fertilizer Sales", "INR/t", fmt(inv.fomPricePerT, 0), fmt(design.annualOutputT > 0 ? (design.fomTpd * design.operatingDays) / design.annualOutputT : 0, 2), fmt(plain.fomRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.fomRevenueLakh)],
        ["1.3", "Liquid fertiliser sales", "INR/t", fmt(inv.lfomPricePerT ?? 1000, 0), "", fmt(plain.lfomRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.lfomRevenueLakh)],
        ["1.4", "Estimated Carbon Credits", "INR/Kg", "—", "0", "0.0", "0.0"],
        ["2", "OPEX", "", "", "", fmt(unit.opexKg, 1), fmtCr(plain.opexLakh)],
        ["2.1", "Feedstock Cost", "INR/t", fmt(plain.weightedPrice, 0), fmt(unit.feedNorm, 1), fmt(plain.feedstockLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.feedstockLakh)],
        ["2.2", "Electricity Cost", "INR/kWh", fmt(plain.powerTariff, 2), fmt(unit.powerNorm, 2), fmt(plain.powerLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.powerLakh)],
        ["2.3", "Direct Manpower Cost", "INR Cr p.a.", fmtCr(plain.labourLakh), "1", fmt(plain.labourLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.labourLakh)],
        ["2.4", "Plant O&M", "INR Cr p.a.", fmtCr(plain.rmLakh), "1", fmt(plain.rmLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.rmLakh)],
        ["3", "EBITDA", "", "", "", fmt(unit.ebitdaKg, 1), fmtCr(plain.ebitdaLakh)],
        ["4", "EBITDA Margin", "%", "", "", pct(margin), pct(margin)],
      ],
    });
    blocks.push({
      kind: "table",
      look: "finance",
      headers: ["Return", "Without incentives", "With central and state subsidy"],
      rows: [
        ["Total CAPEX", cr(plain.capexLakh), cr(supported.netCapexLakh)],
        ["Simple Payback", years(plain.paybackYears), years(supported.paybackYears)],
        ["Screening IRR (10 years)", pct(screeningIrr(plain.capexLakh, plain.ebitdaLakh)), pct(screeningIrr(supported.netCapexLakh, supported.ebitdaLakh))],
      ],
    });
    blocks.push({ kind: "h2", text: "Products Demand Assessment" });
    blocks.push({
      kind: "p",
      text: `CBG demand is read from the host district and the home GA. Host-district demand is ${demandTpd(district.currentDemandTpd)} at present and ${demandTpd(district.futureDemandTpd)} in five years. Home GA demand is ${demandTpd(homeGa?.currentDemandTpd)} at present and ${demandTpd(homeGa?.futureDemandTpd)} later. Addressable GA demand is ${demandTpd(gas.addressableNow)} at present and ${demandTpd(gas.addressable5y)} later. CNG stations are ${fmt(gas.cngNow, 0)} at present and ${fmt(gas.cng5y, 0)} later. Sized output is ${fmt(design.outputTpd, 1)} TPD.`,
    });
    blocks.push({
      kind: "p",
      text: `CBG supply to the CGD entity is proposed by cascade, unless a pipeline injection point is confirmed. The nearest pipeline is ${catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "not listed"}. Pipeline-injection cost is not included in the financial case.`,
    });
  }

  blocks.push({ kind: "h1", text: "13. Risk and sensitivity analysis" });
  blocks.push({
    kind: "p",
    text: "Payback is recalculated at 10, 12, 15, and 20 TPD on the same feed mix. Where the catchment cannot feed the target, the achieved output is shown.",
  });
  const sizes = [10, 12, 15, 20];
  const scenarios = sizes.map((size) => sizeCase(mix, inv, district, size)).filter((row): row is CaseRow => !!row);
  blocks.push({
    kind: "table",
    headers: ["CBG Plant Size (TPD)", "Achieved TPD", "CAPEX", "EBITDA", "Payback without subsidy (Years)", "Payback with subsidy (Years)"],
    rows: scenarios.map((row) => [
      fmt(row.targetTpd, 0),
      fmt(row.design.outputTpd, 1),
      cr(row.plain.capexLakh),
      cr(row.plain.ebitdaLakh),
      row.plain.paybackYears == null ? "—" : fmt(row.plain.paybackYears, 1),
      row.supported.paybackYears == null ? "—" : fmt(row.supported.paybackYears, 1),
    ]),
  });
  blocks.push({
    kind: "table",
    headers: ["Risk", "Reading on this location"],
    rows: [
      ["Feed cover", annualFeedKt > 0 ? `${fmt(cover, 1)}× annual feed` : "No sized feed"],
      ["Feed price", plain ? `${inr(plain.weightedPrice, 0)}/t` : "—"],
      ["Competition", `${catchment.plants.length} CBG plants in touched districts`],
      ["Offtake", `${demandTpd(district.currentDemandTpd)} host demand against ${design ? `${fmt(design.outputTpd, 1)} TPD` : "no"} output`],
      ["Pipeline", catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "Not listed"],
      ["Location score", `${catchment.score} · ${catchment.band}`],
    ],
  });
  blocks.push({ kind: "h2", text: "Suggested Next steps" });
  blocks.push({ kind: "p", text: "For firming up the Draft Feasibility Report" });
  for (const step of [
    "Feedstock Assessment: Conduct BMP analysis of the principal feeds in the catchment to confirm biomethane potential and suitability for anaerobic digestion.",
    "Existing Infrastructure Assessment: Undertake an on-ground assessment of roads, power, water, and any spare civil infrastructure on the proposed plot.",
    "CGD Connectivity: Identify the nearest suitable CGD injection point and assess cascade dispatch or a dedicated pipeline connection.",
    "CBG Transport Economics: Confirm with the authorised CGD entity the cost of moving CBG to the demand centres.",
    "CBG Vendor Meetings: Obtain quotations for the sized packages and confirm the technology route.",
    "Grid Power: Establish the grid electricity tariff and the feasibility of supply at the plot.",
    "Napier Cultivation: Assess land within a short distance of the plant for Napier, where that feed is part of the mix.",
    "Soil and Organic Manure: Establish the local market for solid FOM and liquid fertiliser.",
    "Clearances: Confirm consent to establish, consent to operate, and any environmental clearance required for the plot.",
  ]) {
    blocks.push({ kind: "p", text: step });
  }
  if (design?.notes.length) {
    blocks.push({ kind: "h2", text: "Sizing notes" });
    for (const note of design.notes) blocks.push({ kind: "p", text: note });
  }

  const safe = `${district.district || "location"}`.replace(/[^\w]+/g, "_");
  return { filename: `CBG_DPR_${safe}_${site.radiusKm}km.docx`, blocks };
}
