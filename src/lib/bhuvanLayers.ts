/** Bhuvan basemap LULC layer ids (state-scoped) from ISRO WMS. */
const STATE_LULC: Record<string, string> = {
  "andaman and nicobar": "basemap:AN_LULC",
  "andhra pradesh": "basemap:AP_LULC",
  "arunachal pradesh": "basemap:AR_LULC",
  assam: "basemap:AS_LULC",
  bihar: "basemap:BR_LULC",
  chhattisgarh: "basemap:CG1_LULC",
  chandigarh: "basemap:CH_LULC",
  delhi: "basemap:DL_LULC",
  goa: "basemap:GA_LULC",
  gujarat: "basemap:GJ_LULC",
  haryana: "basemap:HR_LULC",
  "himachal pradesh": "basemap:HP_LULC",
  "jammu and kashmir": "basemap:JK_LULC",
  jharkhand: "basemap:JH_LULC",
  karnataka: "basemap:KA_LULC",
  kerala: "basemap:KL_LULC",
  lakshadweep: "basemap:LD_LULC",
  "madhya pradesh": "basemap:MP_LULC",
  maharashtra: "basemap:MH_LULC",
  manipur: "basemap:MN_LULC",
  meghalaya: "basemap:ML_LULC",
  mizoram: "basemap:MZ_LULC",
  nagaland: "basemap:NL_LULC",
  odisha: "basemap:OR_LULC",
  orissa: "basemap:OR_LULC",
  puducherry: "basemap:PY_LULC",
  punjab: "basemap:PB_LULC",
  rajasthan: "basemap:RJ_LULC",
  sikkim: "basemap:SK_LULC",
  "tamil nadu": "basemap:TN_LULC",
  telangana: "basemap:TS_LULC",
  tripura: "basemap:TR_LULC",
  "uttar pradesh": "basemap:UP_LULC",
  uttarakhand: "basemap:UK_LULC",
  "west bengal": "basemap:WB_LULC",
};

export function bhuvanLulcForState(state: string | null | undefined): string {
  const key = (state || "").toLowerCase().trim();
  return STATE_LULC[key] || "basemap:INDIA_STATE";
}

export const BHUVAN_STATE_OUTLINE = "basemap:INDIA_STATE";
