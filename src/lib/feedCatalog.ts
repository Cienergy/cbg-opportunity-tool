/** Feedstock factors from the CBG location shortlist (19 Nov 2026), plus pellet-only residues. */

export type FeedId =
  | "paddy"
  | "wheat"
  | "maize"
  | "mustard"
  | "cotton"
  | "cane"
  | "soybean"
  | "pressmud"
  | "ofmsw"
  | "napier"
  | "sawdust"
  | "bagasse";

export type FeedDef = {
  id: FeedId;
  label: string;
  /** Catchment screening yield, Nm³ per tonne wet feed. 0 = not a digestion feed. */
  cbgNm3PerT: number;
  /** Plant design yield, tonnes of CBG per tonne of wet feed. 0 = not a digestion feed. */
  plantCbgTPerT: number;
  /** Total solids fraction, wet basis. */
  ts: number;
  /** Moisture fraction, wet basis. */
  moisture: number;
  /** Share of wet feed that becomes pellet/briquette at target moisture. 0 = not a densification feed. */
  pelletYield: number;
  cbg: boolean;
  pellet: boolean;
  form: "straw" | "stalk" | "wet" | "wood" | "grass";
};

/** Paddy design yield, t CBG per t wet feed. Wheat, mustard, and cotton scale from this by the screening-yield ratio. */
const PADDY_PLANT_YIELD = 0.12470723778583812;

export const FEEDS: FeedDef[] = [
  { id: "paddy", label: "Paddy straw", cbgNm3PerT: 60, plantCbgTPerT: PADDY_PLANT_YIELD, ts: 0.85, moisture: 0.15, pelletYield: 0.82, cbg: true, pellet: true, form: "straw" },
  { id: "wheat", label: "Wheat straw", cbgNm3PerT: 70, plantCbgTPerT: PADDY_PLANT_YIELD * (70 / 60), ts: 0.88, moisture: 0.12, pelletYield: 0.86, cbg: true, pellet: true, form: "straw" },
  { id: "maize", label: "Maize stover", cbgNm3PerT: 80, plantCbgTPerT: 0.10008580932938368, ts: 0.85, moisture: 0.15, pelletYield: 0.82, cbg: true, pellet: true, form: "stalk" },
  { id: "mustard", label: "Mustard stalk", cbgNm3PerT: 60, plantCbgTPerT: PADDY_PLANT_YIELD, ts: 0.88, moisture: 0.12, pelletYield: 0.84, cbg: true, pellet: true, form: "stalk" },
  { id: "cotton", label: "Cotton stalk", cbgNm3PerT: 55, plantCbgTPerT: PADDY_PLANT_YIELD * (55 / 60), ts: 0.88, moisture: 0.12, pelletYield: 0.84, cbg: true, pellet: true, form: "stalk" },
  { id: "cane", label: "Cane trash", cbgNm3PerT: 70, plantCbgTPerT: 0.10637850223391272, ts: 0.8, moisture: 0.2, pelletYield: 0.78, cbg: true, pellet: true, form: "straw" },
  { id: "soybean", label: "Soybean residue", cbgNm3PerT: 70, plantCbgTPerT: 0.10743667422721162, ts: 0.86, moisture: 0.14, pelletYield: 0.82, cbg: true, pellet: true, form: "stalk" },
  { id: "pressmud", label: "Press mud", cbgNm3PerT: 80, plantCbgTPerT: 0.04039011711052707, ts: 0.28, moisture: 0.72, pelletYield: 0, cbg: true, pellet: false, form: "wet" },
  { id: "ofmsw", label: "Organic MSW", cbgNm3PerT: 80, plantCbgTPerT: 0.0382435490711164, ts: 0.25, moisture: 0.75, pelletYield: 0, cbg: true, pellet: false, form: "wet" },
  { id: "napier", label: "Napier grass", cbgNm3PerT: 57, plantCbgTPerT: 0.0408916403705249, ts: 0.25, moisture: 0.75, pelletYield: 0.35, cbg: true, pellet: false, form: "grass" },
  { id: "sawdust", label: "Sawdust", cbgNm3PerT: 0, plantCbgTPerT: 0, ts: 0.7, moisture: 0.3, pelletYield: 0.72, cbg: false, pellet: true, form: "wood" },
  { id: "bagasse", label: "Bagasse", cbgNm3PerT: 0, plantCbgTPerT: 0, ts: 0.5, moisture: 0.5, pelletYield: 0.55, cbg: false, pellet: true, form: "wood" },
];

export const FEED_BY_ID = Object.fromEntries(FEEDS.map((f) => [f.id, f])) as Record<FeedId, FeedDef>;

/** State feedstock prices, INR/t. OT is the shortlist fallback. OFMSW is priced at 0 in the sheet. */
export const STATE_PRICES: Record<string, Partial<Record<FeedId, number>>> = {
  TE: { paddy: 3600, wheat: 5500, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  GJ: { paddy: 8000, wheat: 5500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  AP: { paddy: 3800, wheat: 6000, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  UP: { paddy: 3400, wheat: 4800, mustard: 3000, maize: 3200, cane: 3000, pressmud: 600, soybean: 3200, ofmsw: 0 },
  MH: { paddy: 3600, wheat: 5500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 700, soybean: 3200, ofmsw: 0 },
  RJ: { paddy: 5000, wheat: 5000, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  PB: { paddy: 3000, wheat: 4500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  HR: { paddy: 3200, wheat: 4500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  AS: { paddy: 5000, wheat: 5500, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  BR: { paddy: 3500, wheat: 5000, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  CH: { paddy: 3400, wheat: 4500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  CG: { paddy: 3400, wheat: 5500, mustard: 3000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  DL: { paddy: 5000, wheat: 4800, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  GA: { paddy: 4000, wheat: 6000, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  HP: { paddy: 4000, wheat: 5500, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  JK: { paddy: 4000, wheat: 5500, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  JH: { paddy: 4000, wheat: 5500, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  KA: { paddy: 4000, wheat: 6000, mustard: 3500, maize: 3200, cane: 3000, pressmud: 700, soybean: 3200, ofmsw: 0 },
  KL: { paddy: 5000, wheat: 6000, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  MP: { paddy: 3400, wheat: 4500, mustard: 3200, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  OD: { paddy: 3400, wheat: 5500, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  TN: { paddy: 4200, wheat: 6000, mustard: 3500, maize: 3200, cane: 3000, pressmud: 800, soybean: 3200, ofmsw: 0 },
  UK: { paddy: 4000, wheat: 5000, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  WB: { paddy: 4000, wheat: 5500, mustard: 3500, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
  OT: { paddy: 4000, wheat: 5500, mustard: 4000, maize: 3200, cane: 3000, pressmud: 900, soybean: 3200, ofmsw: 0 },
};

const STATE_NAME_TO_CODE: Record<string, string> = {
  telangana: "TE",
  gujarat: "GJ",
  "andhra pradesh": "AP",
  "uttar pradesh": "UP",
  maharashtra: "MH",
  rajasthan: "RJ",
  punjab: "PB",
  haryana: "HR",
  assam: "AS",
  bihar: "BR",
  chandigarh: "CH",
  chhattisgarh: "CG",
  delhi: "DL",
  goa: "GA",
  "himachal pradesh": "HP",
  "jammu & kashmir": "JK",
  "jammu and kashmir": "JK",
  jharkhand: "JH",
  karnataka: "KA",
  kerala: "KL",
  "madhya pradesh": "MP",
  odisha: "OD",
  "tamil nadu": "TN",
  uttarakhand: "UK",
  "west bengal": "WB",
};

export function stateCodeOf(state: string | null | undefined, explicit?: string | null) {
  if (explicit && STATE_PRICES[explicit]) return explicit;
  const key = (state || "").trim().toLowerCase();
  return STATE_NAME_TO_CODE[key] || "OT";
}

export function priceFor(stateCode: string, id: FeedId, pelletPrices: Partial<Record<FeedId, number>>) {
  if (id === "sawdust" || id === "bagasse" || id === "cotton" || id === "napier") {
    return pelletPrices[id] ?? 0;
  }
  const row = STATE_PRICES[stateCode] || STATE_PRICES.OT;
  return row[id] ?? STATE_PRICES.OT[id] ?? 0;
}
