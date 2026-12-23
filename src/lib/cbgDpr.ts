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

const DPR_SECTIONS = [
  "1. Executive Summary",
  "2. Introduction",
  "3. Details regarding plant CBG production capacity",
  "4. Predominant feedstock, procurement procedure for feedstock",
  "5. Technology description",
  "6. Project Schematics and Drawings",
  "7. Project implementation",
  "8. Plant layout, land area requirement and existing infrastructure facilities",
  "9. Operation and Maintenance set up",
  "10. Environment impact protection management",
  "11. Project cost estimate",
  "12. Cost of generation, financial analysis and techno-economic feasibility",
  "13. Risk and sensitivity analysis",
];

function cr(lakh: number) {
  return `₹ ${fmtCr(lakh)} Cr`;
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
  const generated = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

  const blocks: DocBlock[] = [
    { kind: "title", text: "Compressed Biogas (CBG) Plant — location data for DPR" },
    {
      kind: "p",
      text: `Appendix-II format for DPR of a CBG plant. Prepared for Cienergy. Location: ${place}. Coordinates ${fmt(site.lat, 4)}° N, ${fmt(site.lon, 4)}° E. Catchment radius ${site.radiusKm} km. Generated ${generated} IST.`,
    },
    {
      kind: "p",
      text: "Figures come from the location catchment, the shared Technology Selection case when one is saved for this site, and Inventory & Setting. Carbon-credit revenue is left out. Drawings, a dated EPC schedule, and statutory clearances need site work beyond this desk.",
    },
    { kind: "h1", text: "Contents" },
    ...DPR_SECTIONS.map((title) => ({ kind: "p" as const, text: title })),
  ];

  const design = base?.design;
  const plain = base?.plain;
  const supported = base?.supported;

  blocks.push({ kind: "h1", text: "1. Executive Summary" });
  if (design && plain && supported) {
    blocks.push({
      kind: "p",
      text: `The location supports a CBG case of ${fmt(design.outputTpd, 1)} TPD at ${place}. Primary feed in the sized mix is ${primaryLabel}. Catchment surplus is ${fmt(catchment.totalSurplusKtpa, 0)} KTPA across ${catchment.talukas.length} talukas, about ${fmt(cover, 1)} times the annual feed of this case.`,
    });
    blocks.push({
      kind: "p",
      text: `${homeGa ? `Home GA ${homeGa.gaId || ""} ${homeGa.area || ""}, authorised entity ${homeGa.entity || "not listed"}.` : "No GA boundary is matched to this district."} Host-district gas demand is ${demandTpd(district.currentDemandTpd)} now. Five-year demand is ${district.futureDemandTpd > 0 ? demandTpd(district.futureDemandTpd) : homeGa && homeGa.futureDemandTpd > 0 ? `${demandTpd(homeGa.futureDemandTpd)} on the home GA` : "not listed"}. Nearest pipeline is ${catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "not listed"}${district.pipelineName ? ` (${district.pipelineName})` : ""}. ${catchment.plants.length} CBG plants sit in districts touched by the radius.`,
    });
    blocks.push({
      kind: "table",
      headers: ["Particulars", "Without subsidy", "With central and state subsidy"],
      rows: [
        ["Project capex", cr(plain.capexLakh), cr(supported.netCapexLakh)],
        ["Annual revenue", cr(plain.revenueLakh), cr(supported.revenueLakh)],
        ["Annual EBITDA", cr(plain.ebitdaLakh), cr(supported.ebitdaLakh)],
        ["Simple payback", years(plain.paybackYears), years(supported.paybackYears)],
        ["Screening IRR, 10 years", pct(screeningIrr(plain.capexLakh, plain.ebitdaLakh)), pct(screeningIrr(supported.netCapexLakh, supported.ebitdaLakh))],
        ["Central subsidy", cr(plain.centralSubsidyLakh), cr(supported.centralSubsidyLakh)],
        ["State subsidy", cr(plain.stateSubsidyLakh), cr(supported.stateSubsidyLakh)],
      ],
    });
    blocks.push({
      kind: "p",
      text: `CBG is priced at ₹ ${fmt(inv.cbgPricePerKg, 0)}/kg. Capex is the plant-package total without GST, matching Technology Selection. Simple payback is capex divided by EBITDA. The screening IRR uses ten equal EBITDA receipts and leaves out tax, debt, and IDC.`,
    });
  } else {
    blocks.push({
      kind: "p",
      text: `No CBG feed with usable surplus was found within ${site.radiusKm} km of ${place}. Widen the radius or choose another PIN, then export again.`,
    });
  }

  blocks.push({ kind: "h1", text: "2. Introduction" });
  blocks.push({
    kind: "p",
    text: `This note records the location case for a commercial CBG plant at ${place}. It follows the Appendix-II headings so the figures can be carried into a DPR.`,
  });
  blocks.push({
    kind: "table",
    headers: ["Parameter", "Details"],
    rows: [
      ["Project", "CBG manufacturing plant"],
      ["Location", `${district.district}, ${district.state}`],
      ["PIN / point", site.label],
      ["Coordinates", `${fmt(site.lat, 5)}, ${fmt(site.lon, 5)}`],
      ["Catchment", `${site.radiusKm} km · ${catchment.talukas.length} talukas · ${catchment.districtsHit.length} districts`],
      ["Installed capacity", design ? `${fmt(design.outputTpd, 2)} TPD CBG` : "Not sized"],
      ["Configuration", design ? `${design.route}. ${balance(design, "Digesters")}` : "—"],
      ["Primary feedstock", primaryLabel],
      ["Target customers", homeGa?.entity || "CGD entity not matched for this district"],
      ["GA", homeGa ? `${homeGa.gaId || "—"} · ${homeGa.area || "—"}` : "Not matched"],
      ["Electricity required", design ? `${fmt(design.dailyKwh / 1000, 1)} MWh/day` : "—"],
      ["Connected load", design ? `${fmt(design.connectedKw / 1000, 2)} MW` : "—"],
      ["Fresh water", design ? balance(design, "Fresh water") : "—"],
      ["CBG production", design ? `${fmt(design.annualOutputT, 0)} TPA over ${design.operatingDays} days` : "—"],
      ["Solid FOM", design ? `${fmt(design.fomTpd * design.operatingDays, 0)} TPA` : "—"],
      ["Project cost without subsidy", plain ? cr(plain.capexLakh) : "—"],
      ["Project cost with subsidy", supported ? cr(supported.netCapexLakh) : "—"],
      ["Land", design ? `${fmt(design.land.acres, 1)} acres` : "—"],
      ["Location score", `${catchment.score} · ${catchment.band}`],
    ],
  });
  blocks.push({ kind: "h2", text: "Catchment map" });
  blocks.push({
    kind: "p",
    text: `The map shows ${place} and the ${site.radiusKm} km catchment used for feedstock, talukas, and nearby infrastructure. The green ring is the catchment radius. Green points are talukas inside that radius, labelled for the largest surplus.`,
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
      text: `The case is sized from each feed's design CBG yield. Output is ${fmt(design.outputTpd, 2)} TPD, ${fmt(design.annualOutputT, 0)} tonnes a year, on ${design.operatingDays} operating days. The Technology Selection target used here is ${fmt(targetTpd, 1)} TPD${savedHere ? ", taken from the saved case for this site" : ", the desk default until a Technology Selection case is saved"}.`,
    });
    blocks.push({
      kind: "table",
      headers: ["Item", "Value", "Basis"],
      rows: design.balance.map((row) => [row.label, row.value, row.basis]),
    });
    blocks.push({
      kind: "table",
      headers: ["Feed", "Use KTPA", "Intake TPD", "Share", "Design yield kg CBG/t"],
      rows: design.mix.map((row) => [
        row.label,
        fmt(row.useKtpa, 2),
        fmt(row.tpd, 2),
        `${fmt(row.share * 100, 0)}%`,
        fmt((FEED_BY_ID[row.id]?.plantCbgTPerT || 0) * 1000, 1),
      ]),
    });
  } else {
    blocks.push({ kind: "p", text: "Production capacity is not sized because the catchment has no CBG feed." });
  }

  blocks.push({ kind: "h1", text: "4. Predominant feedstock, procurement procedure for feedstock" });
  blocks.push({
    kind: "p",
    text: `Crop and other biomass inside ${site.radiusKm} km total ${fmt(catchment.totalSurplusKtpa, 0)} KTPA surplus. Leading residue is ${catchment.topCrop ? `${catchment.topCrop.label}, ${fmt(catchment.topCrop.ktpa, 1)} KTPA` : "not identified"}. Annual plant feed for the sized case is ${fmt(annualFeedKt, 1)} KTPA.`,
  });
  blocks.push({
    kind: "table",
    headers: ["Feed", "Surplus KTPA", "Share of catchment"],
    rows: catchment.crops.map((crop) => [crop.label, fmt(crop.ktpa, 1), `${fmt(crop.share * 100, 0)}%`]),
  });
  blocks.push({
    kind: "table",
    headers: ["Other biomass", "KTPA", "Note"],
    rows: [
      ["Press mud", fmt(pool.find((row) => row.id === "pressmud")?.availableKtpa || 0, 1), `${catchment.mills.length} sugar mills in touched districts`],
      ["Organic MSW", fmt(pool.find((row) => row.id === "ofmsw")?.availableKtpa || 0, 1), "MSW × organic fraction × collection"],
      ["Napier", fmt(catchment.napierKtpa, 1), "Catchment Napier estimate"],
      ["Sawdust", fmt(catchment.sawdustKtpa, 1), `${catchment.sawmills.length} sawmills`],
      ["Bagasse", fmt(catchment.bagasseKtpa, 1), "Sugar-mill bagasse"],
    ],
  });
  blocks.push({ kind: "h2", text: "District surplus inside the radius" });
  blocks.push({
    kind: "table",
    headers: ["District", "State", "Distance km", "Paddy KTPA", "Maize KTPA", "Wheat KTPA", "Cotton KTPA", "Cane KTPA"],
    rows: feeds.map((row) => [
      row.district,
      row.state,
      `${fmt(row.minKm, 0)}–${fmt(row.maxKm, 0)}`,
      fmt(row.rice, 1),
      fmt(row.maize, 1),
      fmt(row.wheat, 1),
      fmt(row.cotton, 1),
      fmt(row.cane, 1),
    ]),
  });
  if (plain) {
    blocks.push({ kind: "h2", text: "Feedstock bill for the sized case" });
    blocks.push({
      kind: "table",
      headers: ["Feed", "Tonnes/year", "INR/t", "Cost"],
      rows: plain.lines.map((line) => [line.label, fmt(line.tonnes, 0), fmt(line.price, 0), cr(line.costLakh)]),
    });
    blocks.push({
      kind: "p",
      text: `Weighted feed price is ₹ ${fmt(plain.weightedPrice, 0)}/t. The inventory cutoff is ₹ ${fmt(inv.priceCutoff, 0)}/t. ${plain.pricePass ? "The weighted price is within the cutoff." : "The weighted price is above the cutoff."}`,
    });
  }
  blocks.push({
    kind: "p",
    text: "Procurement on this desk is a catchment screen. Straw and stalk need seasonal purchase, baling or loose collection, and storage through the operating year. Press mud and other wet feeds depend on mill supply. Napier needs a cultivation lead time and land near the plant. Supply contracts, BMP tests, and delivered-price quotes are the next procurement steps.",
  });
  blocks.push({
    kind: "table",
    headers: ["Competing CBG plant", "Status", "District", "TPD"],
    rows: catchment.plants.slice(0, 25).map((plant) => [
      plant.plantName || plant.entityName || "Plant",
      plant.status || "—",
      plant.viaDistrict || plant.district || "—",
      fmt(plant.capacityTpd, 1),
    ]),
  });

  blocks.push({ kind: "h1", text: "5. Technology description" });
  blocks.push({ kind: "h2", text: "Main plant equipment, auxiliary equipment, and systems" });
  blocks.push({
    kind: "p",
    text: design
      ? `${design.route}. Feed preparation, digestion, biogas upgrading, cascade storage, digestate separation, and FOM handling are sized from the mix and the inventory ratings.`
      : "Equipment is not sized until a CBG feed mix is available.",
  });
  if (design) {
    blocks.push({
      kind: "table",
      headers: ["Section", "Machine", "Count", "Duty", "Rated", "Motor kW", "Cost"],
      rows: design.machines.map((machine) => [
        machine.section,
        machine.name,
        String(machine.count),
        machine.duty,
        `${fmt(machine.ratedCapacity, 1)} ${machine.unit}`,
        fmt(machine.motorKwTotal, 1),
        cr(machine.costLakh),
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
  blocks.push({ kind: "h2", text: "Plant electrical system" });
  blocks.push({
    kind: "p",
    text: design
      ? `Connected load is ${fmt(design.connectedKw, 0)} kW. Running load is ${fmt(design.runningKw, 0)} kW. Daily energy is ${fmt(design.dailyKwh, 0)} kWh. The costing package includes transformer, MCC, cabling, and DG under other electrical. Power tariff used in Finance is ₹ ${fmt(inv.powerTariff, 2)}/kWh.`
      : "Electrical load is not sized.",
  });
  blocks.push({ kind: "h2", text: "Plant instrumentation and control system" });
  blocks.push({
    kind: "p",
    text: "The plant-package electrical line includes SCADA with the transformer and MCC. Instrument lists, interlocks, gas detection, and the flare sequence belong to the technology vendor and are not itemised on this desk.",
  });

  blocks.push({ kind: "h1", text: "6. Project Schematics and Drawings" });
  blocks.push({
    kind: "p",
    text: "The desk does not issue plot plans or P&IDs. The process sequence used for sizing is feed reception and pretreatment, slurry preparation and hydrolysis where the feed needs it, CSTR digestion, biogas upgrading and compression, cascade storage and dispatch, and digestate separation into solid FOM and liquid fertiliser with recycle.",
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
    text: "A dated execution schedule is not produced here. The package list below is the work breakdown that a DPR execution plan can adopt: land and site preparation, pretreatment, digesters, solid-liquid separation, upgrading, cascades, electrical, civil, support services, engineering, and commissioning.",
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
    text: "Vendor selection, guarantees, and the EPC contract form are outside this export. Use the machine list and package costs as the enquiry basis.",
  });

  blocks.push({ kind: "h1", text: "8. Plant layout, land area requirement and existing infrastructure facilities" });
  blocks.push({
    kind: "p",
    text: `The existing area around the site is the ${site.radiusKm} km catchment shown on the map. A plot plan of the plant itself is not drawn on this desk.`,
  });
  const areaMap = mapBlock(`Area map with ${site.radiusKm} km catchment around ${place}`);
  if (areaMap) blocks.push(areaMap);
  if (design) {
    blocks.push({
      kind: "p",
      text: `Land for the sized CBG plant is ${fmt(design.land.acres, 1)} acres (${fmt(design.land.totalM2, 0)} m², ${fmt(design.land.hectares, 2)} ha). ${design.land.lines.map((line) => line.basis).join(" ")}`,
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
    text: "Roads, water source, grid bay, and spare buildings on a specific plot need a site visit. The land figure is the planning area from output, not a surveyed boundary.",
  });

  blocks.push({ kind: "h1", text: "9. Operation and Maintenance set up" });
  blocks.push({
    kind: "p",
    text: design
      ? `The case runs ${design.operatingDays} days a year and ${design.hoursPerDay} hours a day. Direct labour in the finance case is ${plain ? cr(plain.labourLakh) : "—"} a year. Repairs and maintenance are ${plain ? cr(plain.rmLakh) : "—"}.`
      : "Operating cost is not sized.",
  });
  blocks.push({
    kind: "table",
    headers: ["Item", "Value"],
    rows: [
      ["Operating days", design ? String(design.operatingDays) : "—"],
      ["Hours per day", design ? String(design.hoursPerDay) : "—"],
      ["Raw storage", `${inv.rawStorageDays} days`],
      ["Finished storage", `${inv.finishedStorageDays} days`],
      ["Labour", plain ? `${cr(plain.labourLakh)} / year` : "—"],
      ["Repairs and maintenance", plain ? `${cr(plain.rmLakh)} / year` : "—"],
      ["Power", plain ? `${cr(plain.powerLakh)} / year` : "—"],
    ],
  });

  blocks.push({ kind: "h1", text: "10. Environment impact protection management" });
  blocks.push({
    kind: "p",
    text: "Consent to establish, consent to operate, and any environmental clearance depend on the plot and the state rules. This export does not record a clearance status. The location screen does record cultivation signals and the residue that a CBG plant would divert from the catchment.",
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

  blocks.push({ kind: "h1", text: "11. Project cost estimate" });
  blocks.push({
    kind: "p",
    text: "Cost covers site development, civil works, plant machinery, electrical works, fire protection, and the other packages on the CBG costing sheet. Figures are plant packages without GST, in crores.",
  });
  if (design && plain) {
    blocks.push({
      kind: "table",
      headers: ["Section", "Count", "Quantity", "Cost"],
      rows: [
        ...design.capexLines.map((line) => [line.section, line.count, line.quantity, cr(line.costLakh)]),
        ["Total capex", "—", "Plant packages, without GST", cr(plain.capexLakh)],
      ],
    });
    blocks.push({
      kind: "p",
      text: `Equipment ${cr(plain.machineLakh)}. Civil and land portion carried in the package split ${cr(plain.civilLakh)}. IDC is not calculated on this desk.`,
    });
  }

  blocks.push({ kind: "h1", text: "12. Cost of generation, financial analysis and techno-economic feasibility" });
  if (design && plain && supported) {
    const unit = unitEconomics(plain, design);
    const margin = plain.revenueLakh > 0 ? plain.ebitdaLakh / plain.revenueLakh : null;
    blocks.push({
      kind: "table",
      headers: ["Particulars", "Unit rate", "Norm", "INR/kg CBG", "INR Cr/year"],
      rows: [
        ["Revenue", "", "", fmt(unit.revenueKg, 1), fmtCr(plain.revenueLakh)],
        ["CBG sales", `₹ ${fmt(inv.cbgPricePerKg, 0)}/kg`, "1", fmt(plain.productRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.productRevenueLakh)],
        ["Solid FOM sales", `₹ ${fmt(inv.fomPricePerT, 0)}/t`, fmt(design.annualOutputT > 0 ? (design.fomTpd * design.operatingDays) / design.annualOutputT : 0, 2), fmt(plain.fomRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.fomRevenueLakh)],
        ["Liquid fertiliser sales", `₹ ${fmt(inv.lfomPricePerT ?? 1000, 0)}/t`, "", fmt(plain.lfomRevenueLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.lfomRevenueLakh)],
        ["Carbon credits", "Outside this case", "", "0", "0"],
        ["Opex", "", "", fmt(unit.opexKg, 1), fmtCr(plain.opexLakh)],
        ["Feedstock", `₹ ${fmt(plain.weightedPrice, 0)}/t`, fmt(unit.feedNorm, 1), fmt(plain.feedstockLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.feedstockLakh)],
        ["Electricity", `₹ ${fmt(plain.powerTariff, 2)}/kWh`, fmt(unit.powerNorm, 2), fmt(plain.powerLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.powerLakh)],
        ["Labour", "", "", fmt(plain.labourLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.labourLakh)],
        ["Repairs and maintenance", "", "", fmt(plain.rmLakh * 1e5 / Math.max(design.annualOutputT * 1000, 1), 1), fmtCr(plain.rmLakh)],
        ["EBITDA", "", "", fmt(unit.ebitdaKg, 1), fmtCr(plain.ebitdaLakh)],
        ["EBITDA margin", "", "", pct(margin), pct(margin)],
      ],
    });
    blocks.push({
      kind: "table",
      headers: ["Return", "Without subsidy", "With subsidy"],
      rows: [
        ["Capex", cr(plain.capexLakh), cr(supported.netCapexLakh)],
        ["Simple payback", years(plain.paybackYears), years(supported.paybackYears)],
        ["Screening IRR, 10 years", pct(screeningIrr(plain.capexLakh, plain.ebitdaLakh)), pct(screeningIrr(supported.netCapexLakh, supported.ebitdaLakh))],
      ],
    });
    blocks.push({
      kind: "p",
      text: `CBG demand screen: host district ${demandTpd(district.currentDemandTpd)} now and ${demandTpd(district.futureDemandTpd)} in five years. Home GA demand ${demandTpd(homeGa?.currentDemandTpd)} now and ${demandTpd(homeGa?.futureDemandTpd)} later. GA addressable demand ${demandTpd(gas.addressableNow)} now and ${demandTpd(gas.addressable5y)} later. CNG stations ${fmt(gas.cngNow, 0)} now and ${fmt(gas.cng5y, 0)} later. Sized output is ${fmt(design.outputTpd, 1)} TPD.`,
    });
  }

  blocks.push({ kind: "h1", text: "13. Risk and sensitivity analysis" });
  blocks.push({
    kind: "p",
    text: "Payback is recalculated at 10, 12, 15, and 20 TPD on the same feed mix. If the catchment cannot feed the target, the achieved output is shown.",
  });
  const sizes = [10, 12, 15, 20];
  const scenarios = sizes.map((size) => sizeCase(mix, inv, district, size)).filter((row): row is CaseRow => !!row);
  blocks.push({
    kind: "table",
    headers: ["Target TPD", "Achieved TPD", "Capex", "EBITDA", "Payback without subsidy", "Payback with subsidy"],
    rows: scenarios.map((row) => [
      fmt(row.targetTpd, 0),
      fmt(row.design.outputTpd, 1),
      cr(row.plain.capexLakh),
      cr(row.plain.ebitdaLakh),
      years(row.plain.paybackYears),
      years(row.supported.paybackYears),
    ]),
  });
  blocks.push({
    kind: "table",
    headers: ["Risk", "Reading on this location"],
    rows: [
      ["Feed cover", annualFeedKt > 0 ? `${fmt(cover, 1)}× annual feed` : "No sized feed"],
      ["Feed price", plain ? `₹ ${fmt(plain.weightedPrice, 0)}/t against cutoff ₹ ${fmt(inv.priceCutoff, 0)}/t` : "—"],
      ["Competition", `${catchment.plants.length} CBG plants in touched districts`],
      ["Offtake", `${demandTpd(district.currentDemandTpd)} host demand against ${design ? `${fmt(design.outputTpd, 1)} TPD` : "no"} output`],
      ["Pipeline", catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "Not listed"],
      ["Location score", `${catchment.score} · ${catchment.band}`],
    ],
  });
  blocks.push({ kind: "h2", text: "Next checks before the DPR is firmed up" });
  for (const step of [
    "Confirm delivered feedstock prices and seasonal supply with local aggregators.",
    "Run BMP tests on the feeds that make up the mix.",
    "Visit the plot for land title, road access, water, and the grid connection.",
    "Confirm the CGD injection point, cascade route, and logistics cost with the authorised entity.",
    "Take vendor quotations for the sized packages and replace the desk capex.",
    "Check state consent requirements for the chosen plot.",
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
