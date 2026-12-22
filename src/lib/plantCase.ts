import type { MixLine, ProductKind } from "./plantDesign";

const KEY = "canopy.plantCase.v1";

export type PlantCase = {
  state: string;
  district: string;
  product: ProductKind;
  mix: MixLine[];
  targetOutputTpd: number | null;
};

export function loadPlantCase(): PlantCase | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PlantCase;
  } catch {
    return null;
  }
}

export function savePlantCase(next: PlantCase) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}
