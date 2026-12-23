import type { InventoryConfig } from "./plantInventory";
import type { PlantDesign } from "./plantDesign";

export type EarthworkLine = {
  item: string;
  quantity: number;
  unit: string;
  rate: number;
  rateUnit: string;
  costLakh: number;
  basis: string;
};

export type EarthworksEstimate = {
  plotM2: number;
  lines: EarthworkLine[];
  excavationM3: number;
  totalLakh: number;
};

function tankExcavationM3(design: PlantDesign, foundationDepthM: number) {
  let volume = 0;
  for (const tank of design.tanks) {
    const depth = Math.min(4.5, foundationDepthM + Math.max(tank.heightM, 0) * 0.3);
    const radius =
      tank.diameterM > 0
        ? tank.diameterM / 2 + 1
        : Math.sqrt(Math.max(tank.footprintM2, 0) / Math.PI) + 1;
    volume += tank.count * Math.PI * radius * radius * depth;
  }
  if (volume > 0) return volume;
  const pads = design.machines.reduce((sum, machine) => sum + machine.count, 0);
  return pads * 36 * foundationDepthM;
}

/** Planning earthworks from the sized plot. Rates are inventory assumptions, not a contractor quote. */
export function estimateEarthworks(design: PlantDesign, inv: InventoryConfig): EarthworksEstimate {
  const plotM2 = Math.max(design.land.totalM2, 0);
  const roadM2 = design.land.roadM2 > 0 ? design.land.roadM2 : plotM2 * inv.roadPct;
  const excavationM3 = tankExcavationM3(design, inv.earthFoundationDepthM);
  const levellingM3 = plotM2 * inv.earthCutFillDepthM;
  const lines: EarthworkLine[] = [
    {
      item: "Clearing and grubbing",
      quantity: plotM2,
      unit: "m²",
      rate: inv.earthClearingInrM2,
      rateUnit: "INR/m²",
      costLakh: (plotM2 * inv.earthClearingInrM2) / 1e5,
      basis: "Full plot area from the plant land figure",
    },
    {
      item: "Levelling cut and fill",
      quantity: levellingM3,
      unit: "m³",
      rate: inv.earthworkInrM3,
      rateUnit: "INR/m³",
      costLakh: (levellingM3 * inv.earthworkInrM3) / 1e5,
      basis: `Plot area × ${inv.earthCutFillDepthM} m average cut-fill depth. Cut and fill are treated as balanced.`,
    },
    {
      item: "Tank and foundation excavation",
      quantity: excavationM3,
      unit: "m³",
      rate: inv.earthworkInrM3,
      rateUnit: "INR/m³",
      costLakh: (excavationM3 * inv.earthworkInrM3) / 1e5,
      basis: `Each vessel uses foundation depth ${inv.earthFoundationDepthM} m plus 30% of vessel height, capped at 4.5 m, with 1 m working space.`,
    },
    {
      item: "Internal road formation",
      quantity: roadM2,
      unit: "m²",
      rate: inv.earthRoadInrM2,
      rateUnit: "INR/m²",
      costLakh: (roadM2 * inv.earthRoadInrM2) / 1e5,
      basis:
        design.land.roadM2 > 0
          ? "Road area from the plant land breakup"
          : `Road area taken as ${(inv.roadPct * 100).toFixed(0)}% of the plot`,
    },
    {
      item: "Surplus soil disposal",
      quantity: excavationM3,
      unit: "m³",
      rate: inv.earthDisposalInrM3,
      rateUnit: "INR/m³",
      costLakh: (excavationM3 * inv.earthDisposalInrM3) / 1e5,
      basis: "Excavated soil from tanks and foundations. Levelling is assumed to reuse its own cut.",
    },
  ];
  return {
    plotM2,
    lines,
    excavationM3,
    totalLakh: lines.reduce((sum, line) => sum + line.costLakh, 0),
  };
}
