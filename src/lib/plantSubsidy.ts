import type { FeedId } from "./feedCatalog";
import { plantYieldTPerT, type InventoryConfig } from "./plantInventory";
import type { PlantDesign } from "./plantDesign";

/** MoPNG capital subsidy, INR Cr per TPD, and the ceiling used on the costing sheet. */
const CENTRAL_CORE_CR_PER_TPD = 1.25;
const CENTRAL_OTHER_CR_PER_TPD = 0.75;
const CENTRAL_OTHER_CAPEX_SHARE = 0.5;
const CENTRAL_CAP_CR = 30;

/** State capital subsidy on the return sheet: ₹1 Cr per TPD, and ₹30 Cr unless the state policy states a lower cap. */
const STATE_CR_PER_TPD = 1;
const STATE_DEFAULT_CAP_CR = 30;

const CORE_SECTIONS = new Set([
  "Pretreatment and feed preparation",
  "Digesters and digestion",
  "Solid-liquid separation",
  "Biogas upgrading and compression",
  "Cascade storage and dispatch",
  "Other electrical",
  "Support services",
  "Engineering and consultancy",
  "Auxiliary motors",
  "Hot water generator",
  "Mobile cascades",
  "Contingency",
]);

const OTHER_SECTIONS = new Set(["FOM bagging", "Farm machinery"]);

export type StateSubsidyPolicy = {
  /** Capital subsidy as a fraction of project cost. Null when the sheet gives a range instead of one rate. */
  capexPct: number | null;
  durationYears: number | null;
  capCr: number | null;
  note: string;
};

/** Capital-subsidy rates from the costing workbook Subsidy sheet. */
export const STATE_SUBSIDY: Record<string, StateSubsidyPolicy> = {
  TE: { capexPct: 0.2, durationYears: 5, capCr: 30, note: "20% capital subsidy, Telangana RE Policy 2025, cap ₹30 Cr" },
  AP: { capexPct: 0.35, durationYears: 5, capCr: null, note: "Up to 35% investment subsidy, AP Industrial Development Policy" },
  KA: { capexPct: 0.3, durationYears: 5, capCr: null, note: "About 30% of fixed capital, Karnataka IP 2020-25" },
  MH: { capexPct: 0.7, durationYears: 5, capCr: null, note: "70% of fixed capital in the sheet's Maharashtra PSI case" },
  GJ: { capexPct: 0.25, durationYears: 5, capCr: null, note: "25% of eligible fixed capital, Gujarat CBG Policy" },
  TN: { capexPct: 0.4, durationYears: 1, capCr: null, note: "Up to 40% capital subsidy, Tamil Nadu IP 2021" },
  UP: { capexPct: 0.3, durationYears: 2, capCr: 20, note: "UP Bio-Energy Policy 2022, cap ₹20 Cr" },
  PB: { capexPct: 0, durationYears: null, capCr: null, note: "Punjab support on the sheet is SGST and excise relief, not a capital grant" },
  HR: { capexPct: 0, durationYears: null, capCr: null, note: "Haryana support on the sheet is fee and duty relief, not a capital grant" },
  MP: { capexPct: null, durationYears: 7, capCr: 200, note: "MP Biofuel Scheme lists 10–40% of eligible fixed capital, cap ₹200 Cr. No single rate is applied." },
  CG: { capexPct: 0.3, durationYears: 6, capCr: null, note: "30% fixed-capital subsidy, CG-CBG Policy 2026" },
  BR: { capexPct: 0.15, durationYears: null, capCr: 5, note: "15% of plant and machinery or ₹5 Cr, whichever is lower" },
  RJ: { capexPct: 0, durationYears: null, capCr: null, note: "Rajasthan support on the sheet is duty relief, not a capital grant" },
};

export type SubsidyResult = {
  eligibleShare: number;
  centralLakh: number;
  stateLakh: number;
  statePolicy: StateSubsidyPolicy | null;
  centralCoreLakh: number;
  centralOtherLakh: number;
};

function packageLakh(design: PlantDesign, sections: Set<string>) {
  return design.capexLines.filter((line) => sections.has(line.section)).reduce((sum, line) => sum + line.costLakh, 0);
}

/** Share of CBG output from feeds the sheet marks eligible for MoPNG capital subsidy. Organic MSW is not eligible. */
export function eligibleCbgShare(design: PlantDesign, inv: InventoryConfig) {
  let total = 0;
  let eligible = 0;
  for (const line of design.mix) {
    const cbg = line.useKtpa * 1000 * plantYieldTPerT(inv, line.id as FeedId);
    total += cbg;
    if (line.id !== "ofmsw") eligible += cbg;
  }
  return total > 0 ? eligible / total : 0;
}

export function capitalSubsidy(opts: {
  design: PlantDesign;
  inv: InventoryConfig;
  stateCode: string;
  capexLakh: number;
  centralOn: boolean;
}): SubsidyResult {
  const { design, inv, stateCode, capexLakh, centralOn } = opts;
  const statePolicy = STATE_SUBSIDY[stateCode] ?? null;
  if (design.product !== "cbg" || design.capexLines.length === 0) {
    return { eligibleShare: 0, centralLakh: 0, stateLakh: 0, statePolicy, centralCoreLakh: 0, centralOtherLakh: 0 };
  }

  const eligibleShare = eligibleCbgShare(design, inv);
  const coreCr = packageLakh(design, CORE_SECTIONS) / 100;
  const otherCr = packageLakh(design, OTHER_SECTIONS) / 100;
  const centralCoreCr = Math.min(coreCr, CENTRAL_CORE_CR_PER_TPD * design.outputTpd) * eligibleShare;
  const centralOtherCr = Math.min(otherCr * CENTRAL_OTHER_CAPEX_SHARE, CENTRAL_OTHER_CR_PER_TPD * design.outputTpd) * eligibleShare;
  const centralCr = Math.min(centralCoreCr + centralOtherCr, CENTRAL_CAP_CR);

  const rate = statePolicy?.capexPct ?? 0;
  const baseCr = capexLakh / 100 - (centralOn ? centralCr : 0);
  const stateCap = statePolicy?.capCr ?? STATE_DEFAULT_CAP_CR;
  const stateCr = rate > 0 ? Math.min(Math.max(baseCr, 0) * rate, design.outputTpd * STATE_CR_PER_TPD, stateCap) : 0;

  return {
    eligibleShare,
    centralLakh: centralCr * 100,
    stateLakh: stateCr * 100,
    statePolicy,
    centralCoreLakh: centralCoreCr * 100,
    centralOtherLakh: centralOtherCr * 100,
  };
}
