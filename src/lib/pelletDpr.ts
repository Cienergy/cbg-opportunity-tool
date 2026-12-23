import { catchmentFeedPool } from "./districtFeed";
import type { CatchmentMapImage } from "./catchmentMap";
import type { DocBlock } from "./docxExport";
import { buildLocationCatchment } from "./locationCatchment";
import { defaultMix, designPlant } from "./plantDesign";
import { financePlant } from "./plantFinance";
import type { InventoryConfig } from "./plantInventory";
import { loadPlantCase } from "./plantCase";
import { siteKey, type SelectedSite } from "./SiteContext";
import type { ControlParams, Dataset, District } from "./types";
import { fmt, fmtCr } from "./utils";

function cr(lakh: number) {
  return `INR ${fmtCr(lakh)} Cr`;
}

function placeName(site: SelectedSite, pin?: string) {
  const pinLabel = pin || site.pin;
  if (pinLabel) return `${site.label}, ${site.district}, ${site.state}`;
  return `${site.label}, ${site.district} District, ${site.state}`;
}

export function buildPelletDpr(opts: {
  data: Dataset;
  params: ControlParams;
  site: SelectedSite;
  district: District;
  inv: InventoryConfig;
  map?: CatchmentMapImage | null;
}): { filename: string; blocks: DocBlock[] } {
  const { data, params, site, district, inv, map } = opts;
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
    mode: "pellet",
  });
  const pool = catchmentFeedPool(catchment, inv);
  const saved = loadPlantCase();
  const key = siteKey(site);
  const product = saved?.siteKey === key && saved.product === "briquette" ? "briquette" : "pellet";
  const mix =
    saved?.siteKey === key && saved.mix.length && saved.product === product
      ? saved.mix
      : defaultMix(pool, product);
  const target = saved?.siteKey === key && saved.targetOutputTpd ? saved.targetOutputTpd : 20;
  const design = designPlant({
    product,
    mix,
    inv,
    targetOutputTpd: target,
    stateCode: district.stateCode,
  });
  const finance = financePlant({
    design,
    state: district.state,
    stateCode: district.stateCode,
    govSupport: district.govSupport,
    inv,
    centralSubsidy: false,
    stateSubsidy: false,
  });
  const supported = financePlant({
    design,
    state: district.state,
    stateCode: district.stateCode,
    govSupport: district.govSupport,
    inv,
    centralSubsidy: true,
    stateSubsidy: true,
  });

  const place = placeName(site, site.pin);
  const productLabel = product === "briquette" ? "biomass briquette" : "biomass pellet";
  const annualT = design.annualOutputT;
  const topCrop = catchment.topCrop?.label || "the leading local residue";
  const blocks: DocBlock[] = [];

  blocks.push({ kind: "note", text: "Private & Confidential" });
  blocks.push({ kind: "title", text: "DETAILED PROJECT REPORT (DPR)" });
  blocks.push({
    kind: "h1",
    text: `${site.district.toUpperCase()} ${product === "briquette" ? "BRIQUETTE" : "PELLET"} PROJECT`,
  });
  blocks.push({ kind: "p", text: `Location: ${place}.` });
  blocks.push({
    kind: "p",
    text: `Technology Type: ${product === "briquette" ? "Biomass Briquette" : "Biomass Pellet"} Manufacturing.`,
  });
  blocks.push({
    kind: "p",
    text: `Catchment: ${site.radiusKm} km around ${fmt(site.lat, 4)}, ${fmt(site.lon, 4)}.`,
  });
  blocks.push({
    kind: "note",
    text: "This screening DPR uses the pinned location, the Technology Selection mix, and the finance case. It follows the pellet-plant report structure. Contract, statutory filing, and offtake statements are included only where the desk has a figure.",
  });

  blocks.push({ kind: "h1", text: "1. Project Brief" });
  blocks.push({
    kind: "p",
    text: `This Detailed Project Report outlines a ${productLabel} manufacturing facility at ${place}. The plant converts locally available biomass residues into ${product === "briquette" ? "briquettes" : "pellets"} for industrial and institutional customers.`,
  });
  blocks.push({ kind: "h2", text: "1.1. Key Project Parameters" });
  blocks.push({
    kind: "table",
    headers: ["Parameter", "Screening value"],
    rows: [
      ["Product", product === "briquette" ? "Biomass briquettes" : "Biomass pellets"],
      ["Installed capacity", `${fmt(design.outputTpd, 1)} TPD · ${fmt(annualT, 0)} t/year`],
      ["Primary feedstock", topCrop],
      ["Biomass catchment", `${site.radiusKm} km · ${catchment.talukas.length} talukas`],
      ["Feed requirement", `${fmt(design.annualFeedT / 1000, 1)} KTPA`],
      ["Project capex", cr(finance.capexLakh)],
      ["Land", `${fmt(design.land.acres, 2)} acres`],
    ],
  });

  blocks.push({ kind: "h2", text: "1.2. Key Project Propositions" });
  blocks.push({
    kind: "bullet",
    runs: [
      {
        text: `Feedstock: catchment surplus is ${fmt(catchment.totalSurplusKtpa, 0)} KTPA within ${site.radiusKm} km. The sized plant needs ${fmt(design.annualFeedT / 1000, 1)} KTPA.`,
      },
    ],
  });
  blocks.push({
    kind: "bullet",
    runs: [
      {
        text: `Competition: ${catchment.pellets.length} pellet or briquette units and ${catchment.closed.length} closed units sit inside the radius.`,
      },
    ],
  });
  blocks.push({
    kind: "bullet",
    runs: [
      {
        text: `Unit economics: EBITDA is ${cr(finance.ebitdaLakh)} a year on revenue of ${cr(finance.revenueLakh)}, before subsidy.`,
      },
    ],
  });
  blocks.push({
    kind: "bullet",
    runs: [
      {
        text: "Policy support: central MNRE CFA and the state machinery subsidy can be switched on in Financial Modelling. The base case below leaves both off.",
      },
    ],
  });

  blocks.push({ kind: "h2", text: "1.3. Key Risks & Mitigation Steps" });
  blocks.push({
    kind: "p",
    text: "Seasonal residue supply, pellet price movement, and commissioning delay are the main screening risks. Mitigation is a catchment that covers the feed requirement, a mix that is not a single residue where the radius allows it, and a finance case that is read both with and without subsidy.",
  });

  blocks.push({ kind: "h1", text: "2. Strategic Location Advantage" });
  blocks.push({ kind: "h2", text: "2.1. Strong Feedstock Availability" });
  blocks.push({
    kind: "p",
    text: `Within ${site.radiusKm} km of ${place}, surplus biomass is ${fmt(catchment.totalSurplusKtpa, 0)} KTPA across ${catchment.talukas.length} talukas. The leading residue is ${topCrop}${catchment.topCrop ? ` at ${fmt(catchment.topCrop.ktpa, 1)} KTPA` : ""}.`,
  });
  if (map) {
    blocks.push({
      kind: "image",
      key: "catchment-map",
      bytes: map.bytes,
      width: map.width,
      height: map.height,
      alt: `Catchment map for ${place}, ${site.radiusKm} km radius`,
    });
  }
  blocks.push({
    kind: "table",
    headers: ["Crop residue", "Surplus, KTPA", "Share"],
    rows: catchment.crops
      .filter((crop) => crop.ktpa > 0)
      .slice(0, 12)
      .map((crop) => [crop.label, fmt(crop.ktpa, 1), `${fmt(crop.share * 100, 0)}%`]),
  });
  blocks.push({
    kind: "p",
    text: `Other biomass in the radius includes cane residue ${fmt(catchment.caneKtpa, 1)} KTPA, sawdust ${fmt(catchment.sawdustKtpa, 1)} KTPA, bagasse ${fmt(catchment.bagasseKtpa, 1)} KTPA, and Napier or energy crop ${fmt(catchment.napierKtpa, 1)} KTPA.`,
  });

  blocks.push({ kind: "h2", text: "2.2. Demand and local supply" });
  blocks.push({
    kind: "p",
    text: `Industrial biomass in the touched districts is ${fmt(catchment.industrialKtpa, 0)} KTPA, counted from sawdust, bagasse, MSW, and soybean. This is a supply-side industrial residue figure, not a counted pellet offtake survey. Existing pellet and briquette units inside ${site.radiusKm} km number ${catchment.pellets.length}.`,
  });
  blocks.push({
    kind: "table",
    headers: ["Demand and supply signal", "Value"],
    rows: [
      ["Industrial biomass in touched districts", `${fmt(catchment.industrialKtpa, 0)} KTPA`],
      ["Pellet / briquette units in radius", String(catchment.pellets.length)],
      ["Closed units in radius", String(catchment.closed.length)],
      ["Host district", `${district.district}, ${district.state}`],
    ],
  });

  blocks.push({ kind: "h1", text: "3. Pellet Plant Technology & Process" });
  blocks.push({ kind: "h2", text: "3.1. Technology" });
  blocks.push({
    kind: "p",
    text: `The Technology Selection case sizes a ${design.route} line at ${fmt(design.outputTpd, 1)} ${design.outputUnit}. Feed intake is ${fmt(design.feedTpd, 1)} TPD. Connected load is ${fmt(design.connectedKw, 0)} kW.`,
  });
  blocks.push({ kind: "h2", text: "3.2. Process" });
  blocks.push({
    kind: "p",
    text: "The sized case follows the inventory route: receiving, drying where the mix needs it, grinding, pelletising or briquetting, cooling, and packing. Machine counts below come from that sizing.",
  });
  blocks.push({
    kind: "table",
    headers: ["Machine", "Section", "Count", "Duty"],
    rows: design.machines.slice(0, 16).map((machine) => [
      machine.name,
      machine.section,
      String(machine.count),
      machine.duty,
    ]),
  });

  blocks.push({ kind: "h1", text: "4. Land, Plant Layout & Infrastructure" });
  blocks.push({
    kind: "p",
    text: `The sized plot is ${fmt(design.land.totalM2, 0)} m², or ${fmt(design.land.acres, 2)} acres, including built area, road, and green cover from the Technology Selection land breakup.`,
  });
  blocks.push({
    kind: "table",
    headers: ["Land line", "Area, m²"],
    rows: design.land.lines.map((line) => [line.section, fmt(line.areaM2, 0)]),
  });

  blocks.push({ kind: "h1", text: "5. Project Implementation Schedule" });
  blocks.push({
    kind: "p",
    text: "A screening schedule for a plant of this size is land and approvals, procurement, civil works and installation, then commissioning. Dates are set when the site is locked for execution. This export does not assign a calendar.",
  });

  blocks.push({ kind: "h1", text: "6. Organization Structure" });
  blocks.push({
    kind: "p",
    text: "The operating team is a plant manager, shift supervisors, operators, and helpers sized to the selected line. Named appointments are outside this screening export.",
  });

  blocks.push({ kind: "h1", text: "7. Risk Mitigation" });
  blocks.push({
    kind: "table",
    headers: ["Risk", "Screening mitigation"],
    rows: [
      [
        "Feedstock availability",
        `Radius surplus ${fmt(catchment.totalSurplusKtpa, 0)} KTPA against plant need ${fmt(design.annualFeedT / 1000, 1)} KTPA.`,
      ],
      ["Feedstock price", `Weighted feed cost is INR ${fmt(finance.weightedPrice, 0)} per tonne on the selected mix.`],
      ["Competition", `${catchment.competitors} competing units inside ${site.radiusKm} km.`],
      ["Subsidy timing", "Base case leaves central and state subsidy off. The incentivized case switches both on."],
    ],
  });

  blocks.push({ kind: "h1", text: "8. Regulatory and Statutory Compliance Status" });
  blocks.push({
    kind: "p",
    text: "Factory, pollution-control, fire, weighbridge, and labour registrations are required before commercial operation. Filing status is project-specific and is not stored in this desk.",
  });

  blocks.push({ kind: "h1", text: "9. Subsidies and Incentives" });
  blocks.push({
    kind: "table",
    headers: ["Layer", "Screening amount", "Base case"],
    rows: [
      ["Central MNRE CFA", cr(supported.centralSubsidyLakh), "Off"],
      [`State subsidy, ${district.state}`, cr(supported.stateSubsidyLakh), "Off"],
    ],
  });
  blocks.push({
    kind: "p",
    text: "These amounts follow the finance sheet for the selected state. They are not treated as received.",
  });

  blocks.push({ kind: "h1", text: "10. Project Financials" });
  blocks.push({
    kind: "p",
    text: "The base case leaves subsidy off. The incentivized case deducts central and state subsidy from capex.",
  });
  blocks.push({
    kind: "table",
    headers: ["Particular", "Base case", "With subsidy"],
    look: "finance",
    rows: [
      ["Project capex", cr(finance.capexLakh), cr(supported.netCapexLakh)],
      ["Annual revenue", cr(finance.revenueLakh), cr(supported.revenueLakh)],
      ["Feedstock cost", cr(finance.feedstockLakh), cr(supported.feedstockLakh)],
      ["EBITDA", cr(finance.ebitdaLakh), cr(supported.ebitdaLakh)],
      [
        "Simple payback",
        finance.paybackYears ? `${fmt(finance.paybackYears, 1)} years` : "No surplus",
        supported.paybackYears ? `${fmt(supported.paybackYears, 1)} years` : "No surplus",
      ],
    ],
  });
  blocks.push({
    kind: "table",
    headers: ["Cost line", "INR Cr / year"],
    rows: [
      ["Power", fmtCr(finance.powerLakh)],
      ["Labour", fmtCr(finance.labourLakh)],
      ["Rent", fmtCr(finance.rentLakh)],
      ["Other operating cost", fmtCr(finance.opexLakh)],
    ],
  });

  blocks.push({ kind: "h1", text: "11. Annexures" });
  blocks.push({ kind: "h2", text: `Annexure 1: Feedstock within ${site.radiusKm} km` });
  blocks.push({
    kind: "table",
    headers: ["Taluka", "District", "Km", "Surplus, KTPA"],
    rows: catchment.talukas.slice(0, 25).map((taluka) => [
      taluka.taluka || "—",
      taluka.district || "—",
      fmt(taluka.distanceKm, 1),
      fmt(taluka.totalSurplusKtpa, 1),
    ]),
  });
  blocks.push({ kind: "h2", text: "Annexure 2: Competition inside the radius" });
  blocks.push({
    kind: "table",
    headers: ["Unit", "Place", "Km", "TPD"],
    rows: catchment.pellets.slice(0, 25).map((unit) => [
      unit.company || "Unit",
      unit.taluka || unit.place || unit.district || "—",
      fmt(unit.distanceKm, 1),
      fmt(unit.capacityTpd, 0),
    ]),
  });
  blocks.push({ kind: "h2", text: "Annexure 3: Capex breakup" });
  blocks.push({
    kind: "table",
    headers: ["Section", "Item", "INR Cr"],
    rows: (design.capexLines.length
      ? design.capexLines.map((line) => [line.section, line.quantity, fmtCr(line.costLakh)])
      : design.machines.map((machine) => [machine.section, machine.name, fmtCr(machine.costLakh)])),
  });

  const safe = `${site.district}_${site.label}`.replace(/[^\w]+/g, "_");
  return { filename: `Pellet_DPR_${safe}_${site.radiusKm}km.docx`, blocks };
}
