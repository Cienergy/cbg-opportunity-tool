import { useSyncExternalStore } from "react";
import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import type { MixLine, ProductKind } from "./plantDesign";

const KEY = "canopy.plantCase.v2";

export type PlantCase = {
  state: string;
  district: string;
  siteKey?: string;
  product: ProductKind;
  mix: MixLine[];
  targetOutputTpd: number | null;
  poolAvail?: Partial<Record<string, number>>;
};

const listeners = new Set<() => void>();

function read(): PlantCase | null {
  try {
    const raw = localStorage.getItem(KEY) || sessionStorage.getItem("canopy.plantCase.v1");
    if (!raw) return null;
    return JSON.parse(raw) as PlantCase;
  } catch {
    return null;
  }
}

let current: PlantCase | null = typeof localStorage === "undefined" ? null : read();

function emit() {
  listeners.forEach((fn) => fn());
}

export function loadPlantCase(): PlantCase | null {
  return current;
}

export function savePlantCase(next: PlantCase) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  emit();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function usePlantCase() {
  return useSyncExternalStore(subscribe, loadPlantCase, () => null);
}

/**
 * When inventory changes a catchment quantity, a mix line that was using the
 * full previous quantity follows the new quantity. A partial use is only clamped.
 * A feed that was unavailable and now has surplus is added at the full quantity.
 */
export function syncMixToPool(
  mix: MixLine[],
  pool: { id: FeedId; availableKtpa: number }[],
  product: ProductKind,
  previousAvail?: Partial<Record<string, number>>
): MixLine[] {
  if (!mix.length || !pool.length) return mix;
  let changed = false;
  const next = mix.map((line) => {
    const before = previousAvail?.[line.id];
    const after = pool.find((row) => row.id === line.id)?.availableKtpa;
    if (after == null) return line;
    const wasFull = before != null && Math.abs(line.useKtpa - before) < 0.05;
    const useKtpa = wasFull ? after : Math.min(line.useKtpa, after);
    if (Math.abs(useKtpa - line.useKtpa) > 0.001) changed = true;
    return { ...line, useKtpa };
  });
  for (const row of pool) {
    if (row.availableKtpa <= 0) continue;
    const def = FEED_BY_ID[row.id];
    if (!def || (product === "cbg" ? !def.cbg : !def.pellet)) continue;
    const wasMissing = previousAvail == null || previousAvail[row.id] == null || previousAvail[row.id]! <= 0;
    if (!next.some((line) => line.id === row.id) && wasMissing) {
      next.push({ id: row.id, useKtpa: row.availableKtpa });
      changed = true;
    }
  }
  return changed ? next : mix;
}
