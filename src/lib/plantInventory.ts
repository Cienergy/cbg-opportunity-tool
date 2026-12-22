import { useSyncExternalStore } from "react";
import type { FeedId } from "./feedCatalog";

export type MachineSpec = {
  id: string;
  name: string;
  line: "cbg" | "pellet" | "briquette" | "both";
  /** Rated throughput in the unit below. */
  capacity: number;
  unit: "TPH" | "m3" | "Nm3/h" | "kW";
  motorKw: number;
  /** Indicative planning cost, INR lakh. Editable. */
  costLakh: number;
  note: string;
};

export type InventoryConfig = {
  cbgDensity: number;
  cbgDays: number;
  pelletDays: number;
  pelletHours: number;
  briquetteHours: number;
  digesterTs: number;
  hrtStrawDays: number;
  hrtWetDays: number;
  digesterFill: number;
  maxDigesterM3: number;
  gasStorageHours: number;
  rawToCbgFactor: number;
  organicFraction: number;
  mswCollection: number;
  pelletTargetMoisture: number;
  briquetteTargetMoisture: number;
  rawStorageDays: number;
  finishedStorageDays: number;
  powerTariff: number;
  loadFactor: number;
  labourLakhPerYear: number;
  civilPct: number;
  cbgPricePerKg: number;
  pelletPricePerT: number;
  briquettePricePerT: number;
  fomPricePerT: number;
  fomTPerTCbg: number;
  priceCutoff: number;
  pelletPrices: Partial<Record<FeedId, number>>;
  machines: MachineSpec[];
};

const STORE_KEY = "canopy.inventory.v1";

export const DEFAULT_MACHINES: MachineSpec[] = [
  { id: "cbg-shredder", name: "Bale shredder / twin-shaft shredder", line: "cbg", capacity: 8, unit: "TPH", motorKw: 110, costLakh: 45, note: "Straw and stalk opening before digestion" },
  { id: "cbg-extruder", name: "Bio-extruder", line: "cbg", capacity: 7, unit: "TPH", motorKw: 75, costLakh: 55, note: "Fibre opening for paddy, wheat, maize, cane trash" },
  { id: "cbg-pulper", name: "Wet-feed pulper", line: "cbg", capacity: 10, unit: "TPH", motorKw: 45, costLakh: 28, note: "Press mud, organic MSW, Napier" },
  { id: "cbg-pretreat", name: "Pretreatment / slurry tank", line: "cbg", capacity: 1, unit: "m3", motorKw: 15, costLakh: 0.35, note: "Cost is INR lakh per m³ of tank. Motor is the agitator." },
  { id: "cbg-digester", name: "CSTR digester", line: "cbg", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.22, note: "Cost is INR lakh per m³ working volume" },
  { id: "cbg-agitator", name: "Digester agitator", line: "cbg", capacity: 1000, unit: "m3", motorKw: 18, costLakh: 12, note: "One agitator set per 1,000 m³, minimum 2 per digester" },
  { id: "cbg-gasholder", name: "Double-membrane gas holder", line: "cbg", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.08, note: "Cost is INR lakh per m³. Volume follows storage hours." },
  { id: "cbg-scrubber", name: "H2S scrubber and gas cleaning", line: "cbg", capacity: 500, unit: "Nm3/h", motorKw: 25, costLakh: 40, note: "Sized on raw biogas flow" },
  { id: "cbg-upgrading", name: "Biogas upgrading (VPSA / membrane)", line: "cbg", capacity: 500, unit: "Nm3/h", motorKw: 90, costLakh: 180, note: "Sized on raw biogas flow" },
  { id: "cbg-compressor", name: "CBG compressor to 250 bar", line: "cbg", capacity: 300, unit: "Nm3/h", motorKw: 75, costLakh: 95, note: "Sized on finished CBG flow" },
  { id: "cbg-separator", name: "Digestate separator", line: "cbg", capacity: 15, unit: "TPH", motorKw: 22, costLakh: 32, note: "Splits slurry into FOM and LFOM" },
  { id: "cbg-lfom", name: "LFOM storage tank", line: "cbg", capacity: 1, unit: "m3", motorKw: 7.5, costLakh: 0.18, note: "Cost is INR lakh per m³. Holds 7 days of liquid digestate." },
  { id: "cbg-pump", name: "Slurry feed pump", line: "cbg", capacity: 40, unit: "TPH", motorKw: 18, costLakh: 8, note: "Duty plus standby" },
  { id: "pel-shredder", name: "Twin-shaft shredder", line: "both", capacity: 6, unit: "TPH", motorKw: 110, costLakh: 42, note: "Bales, stalks, bagasse" },
  { id: "pel-sawdust", name: "Sawdust maker", line: "both", capacity: 2, unit: "TPH", motorKw: 55, costLakh: 18, note: "Wood offcuts before the hammer mill" },
  { id: "pel-dryer", name: "Flash dryer", line: "both", capacity: 5, unit: "TPH", motorKw: 40, costLakh: 38, note: "Used when feed moisture is above the product target" },
  { id: "pel-hammer", name: "Hammer mill", line: "pellet", capacity: 3, unit: "TPH", motorKw: 110, costLakh: 28, note: "Grind to 3–6 mm for the pellet mill" },
  { id: "briq-crusher", name: "Briquette crusher", line: "briquette", capacity: 3, unit: "TPH", motorKw: 55, costLakh: 16, note: "Coarser grind than pellets, about 8–12 mm" },
  { id: "pel-mill", name: "Ring-die pellet mill", line: "pellet", capacity: 1.5, unit: "TPH", motorKw: 160, costLakh: 48, note: "Finished pellet output" },
  { id: "briq-press", name: "Briquette press", line: "briquette", capacity: 1.5, unit: "TPH", motorKw: 68, costLakh: 22, note: "90 mm briquette, about 1.5–2 TPH class" },
  { id: "pel-cooler", name: "Pellet cooler", line: "pellet", capacity: 3, unit: "TPH", motorKw: 12, costLakh: 14, note: "Cools pellets after the die" },
  { id: "pel-screen", name: "Screener", line: "both", capacity: 4, unit: "TPH", motorKw: 5.5, costLakh: 6, note: "Fines return to the mill or press" },
  { id: "pel-bag", name: "Bagging line", line: "both", capacity: 3, unit: "TPH", motorKw: 4, costLakh: 8, note: "25–50 kg bags" },
  { id: "pel-silo", name: "Raw-material silo / covered yard", line: "both", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.04, note: "Cost is INR lakh per m³ of storage" },
  { id: "pel-finished", name: "Finished-goods godown", line: "both", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.05, note: "Cost is INR lakh per m³ of storage" },
];

export const DEFAULT_INVENTORY: InventoryConfig = {
  cbgDensity: 0.72,
  cbgDays: 330,
  pelletDays: 300,
  pelletHours: 20,
  briquetteHours: 16,
  digesterTs: 0.1,
  hrtStrawDays: 35,
  hrtWetDays: 28,
  digesterFill: 0.85,
  maxDigesterM3: 6000,
  gasStorageHours: 3,
  rawToCbgFactor: 0.55,
  organicFraction: 0.5,
  mswCollection: 0.7,
  pelletTargetMoisture: 0.12,
  briquetteTargetMoisture: 0.14,
  rawStorageDays: 15,
  finishedStorageDays: 7,
  powerTariff: 8,
  loadFactor: 0.75,
  labourLakhPerYear: 48,
  civilPct: 0.25,
  cbgPricePerKg: 46,
  pelletPricePerT: 9000,
  briquettePricePerT: 7500,
  fomPricePerT: 1500,
  fomTPerTCbg: 3.5,
  priceCutoff: 4000,
  pelletPrices: { sawdust: 4500, bagasse: 2200, cotton: 2800, napier: 1800 },
  machines: DEFAULT_MACHINES,
};

function mergeInventory(raw: Partial<InventoryConfig> | null): InventoryConfig {
  const machines = DEFAULT_MACHINES.map((base) => {
    const over = raw?.machines?.find((m) => m.id === base.id);
    return over ? { ...base, ...over, id: base.id, name: base.name, line: base.line, unit: base.unit } : base;
  });
  return {
    ...DEFAULT_INVENTORY,
    ...raw,
    pelletPrices: { ...DEFAULT_INVENTORY.pelletPrices, ...raw?.pelletPrices },
    machines,
  };
}

function readStore(): InventoryConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return mergeInventory(raw ? (JSON.parse(raw) as Partial<InventoryConfig>) : null);
  } catch {
    return mergeInventory(null);
  }
}

let cache = typeof localStorage === "undefined" ? mergeInventory(null) : readStore();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getInventory() {
  return cache;
}

export function setInventory(next: InventoryConfig) {
  cache = mergeInventory(next);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cache));
  } catch {
    /* ignore quota */
  }
  emit();
}

export function resetInventory() {
  cache = mergeInventory(null);
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}

export function useInventory() {
  const inventory = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getInventory,
    getInventory
  );
  return { inventory, setInventory, resetInventory };
}

export function machineById(inv: InventoryConfig, id: string) {
  return inv.machines.find((m) => m.id === id) ?? DEFAULT_MACHINES.find((m) => m.id === id)!;
}
