import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro } from "../components/ui";
import { useData } from "../lib/DataContext";
import { useInventory, type InventoryConfig, type MachineSpec } from "../lib/plantInventory";
import type { FeedId } from "../lib/feedCatalog";
import { ThresholdsPage } from "./ThresholdsPage";

const NUMBER_FIELDS: { key: keyof InventoryConfig; label: string; step?: string }[] = [
  { key: "cbgDensity", label: "CBG density (kg/Nm³)", step: "0.01" },
  { key: "cbgDays", label: "CBG operating days" },
  { key: "pelletDays", label: "Pellet / briquette days" },
  { key: "pelletHours", label: "Pellet hours per day" },
  { key: "briquetteHours", label: "Briquette hours per day" },
  { key: "digesterTs", label: "Digester slurry TS (fraction)", step: "0.01" },
  { key: "hrtStrawDays", label: "HRT, straw-led (days)" },
  { key: "hrtWetDays", label: "HRT, wet feed (days)" },
  { key: "digesterFill", label: "Digester fill factor", step: "0.01" },
  { key: "maxDigesterM3", label: "Max digester working volume (m³)" },
  { key: "gasStorageHours", label: "Gas storage (hours)" },
  { key: "rawToCbgFactor", label: "CBG share of raw biogas", step: "0.01" },
  { key: "organicFraction", label: "Organic fraction of MSW", step: "0.01" },
  { key: "mswCollection", label: "MSW collection efficiency", step: "0.01" },
  { key: "pelletTargetMoisture", label: "Pellet target moisture", step: "0.01" },
  { key: "briquetteTargetMoisture", label: "Briquette target moisture", step: "0.01" },
  { key: "rawStorageDays", label: "Raw storage (days)" },
  { key: "finishedStorageDays", label: "Finished storage (days)" },
  { key: "powerTariff", label: "Power tariff (INR/kWh)" },
  { key: "loadFactor", label: "Motor load factor", step: "0.01" },
  { key: "labourLakhPerYear", label: "Labour (INR lakh/year)" },
  { key: "civilPct", label: "Civil and installation (fraction)", step: "0.01" },
  { key: "cbgPricePerKg", label: "CBG price (INR/kg)" },
  { key: "pelletPricePerT", label: "Pellet price (INR/t)" },
  { key: "briquettePricePerT", label: "Briquette price (INR/t)" },
  { key: "fomPricePerT", label: "FOM price (INR/t)" },
  { key: "fomTPerTCbg", label: "FOM tonnes per tonne CBG", step: "0.1" },
  { key: "priceCutoff", label: "Feedstock price cutoff (INR/t)" },
];

const PELLET_PRICE_FIELDS: { id: FeedId; label: string }[] = [
  { id: "sawdust", label: "Sawdust price (INR/t)" },
  { id: "bagasse", label: "Bagasse price (INR/t)" },
  { id: "cotton", label: "Cotton stalk price (INR/t)" },
  { id: "napier", label: "Napier price (INR/t)" },
];

export function InventoryPage() {
  const { mode } = useData();
  const { inventory, setInventory, resetInventory } = useInventory();

  const setNum = (key: keyof InventoryConfig, value: number) => {
    setInventory({ ...inventory, [key]: value });
  };

  const setMachine = (id: string, patch: Partial<MachineSpec>) => {
    setInventory({
      ...inventory,
      machines: inventory.machines.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const visible = inventory.machines.filter((m) => {
    if (mode === "cbg") return m.line === "cbg" || m.line === "both";
    return m.line === "pellet" || m.line === "briquette" || m.line === "both";
  });

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow="Inventory & Setting"
        title="Inventory & Setting"
        body="Machine ratings, tank rules, prices, and the screening gates used by Scan, Technology Selection, and Finance. Inventory values stay in this browser."
        action={
          <Button variant="secondary" onClick={resetInventory}>
            Reset inventory
          </Button>
        }
      />

      <Card>
        <CardHeader
          title="Process and finance settings"
          subtitle="CBG yields and state straw prices stay on the shortlist. These knobs size the plant and the cash figures."
        />
        <CardBody className="grid gap-3 md:grid-cols-3">
          {NUMBER_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input
                type="number"
                step={f.step || "1"}
                value={Number(inventory[f.key] as number)}
                onChange={(e) => setNum(f.key, Number(e.target.value))}
              />
            </Field>
          ))}
          {PELLET_PRICE_FIELDS.map((f) => (
            <Field key={f.id} label={f.label}>
              <Input
                type="number"
                value={inventory.pelletPrices[f.id] ?? 0}
                onChange={(e) =>
                  setInventory({
                    ...inventory,
                    pelletPrices: { ...inventory.pelletPrices, [f.id]: Number(e.target.value) },
                  })
                }
              />
            </Field>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={mode === "pellet" ? "Pellet and briquette machines" : "CBG machines"}
          subtitle="Capacity, motor, and indicative cost. Switch business mode to edit the other line."
        />
        <CardBody className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">Machine</th>
                <th className="px-3 py-2">Capacity</th>
                <th className="px-3 py-2">Unit</th>
                <th className="px-3 py-2">Motor kW</th>
                <th className="px-3 py-2">Cost, INR lakh</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((m) => (
                <tr key={m.id} className="border-t border-line/60 align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium text-navy">{m.name}</div>
                    <div className="text-[11px] text-muted">{m.note}</div>
                  </td>
                  <td className="px-3 py-2">
                    <Input type="number" step="0.1" value={m.capacity} onChange={(e) => setMachine(m.id, { capacity: Number(e.target.value) })} />
                  </td>
                  <td className="px-3 py-2 text-xs text-muted">{m.unit}</td>
                  <td className="px-3 py-2">
                    <Input type="number" step="0.1" value={m.motorKw} onChange={(e) => setMachine(m.id, { motorKw: Number(e.target.value) })} />
                  </td>
                  <td className="px-3 py-2">
                    <Input type="number" step="0.01" value={m.costLakh} onChange={(e) => setMachine(m.id, { costLakh: Number(e.target.value) })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <ThresholdsPage />
    </div>
  );
}
