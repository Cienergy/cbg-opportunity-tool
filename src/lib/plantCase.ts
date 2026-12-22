import { useSyncExternalStore } from "react";
import type { MixLine, ProductKind } from "./plantDesign";

const KEY = "canopy.plantCase.v2";

export type PlantCase = {
  state: string;
  district: string;
  siteKey?: string;
  product: ProductKind;
  mix: MixLine[];
  targetOutputTpd: number | null;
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
