import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro, Select } from "../components/ui";
import { useData } from "../lib/DataContext";
import {
  newMachineId,
  plantYieldTPerT,
  useInventory,
  type InventoryConfig,
  type MachineLine,
  type MachineSizing,
  type MachineSpec,
  type MachineUnit,
} from "../lib/plantInventory";
import { FEEDS, type FeedId } from "../lib/feedCatalog";
import { crInput, lakhFromCr } from "../lib/utils";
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
  { key: "labourLakhPerYear", label: "CBG labour (INR Cr/year)", step: "0.01" },
  { key: "civilPct", label: "Civil and installation (fraction)", step: "0.01" },
  { key: "cbgPricePerKg", label: "CBG price (INR/kg)" },
  { key: "pelletPricePerT", label: "Pellet price (INR/t)" },
  { key: "briquettePricePerT", label: "Briquette price (INR/t)" },
  { key: "fomPricePerT", label: "FOM price (INR/t)" },
  { key: "lfomPricePerT", label: "Liquid fertiliser price (INR/t)" },
  { key: "handlingLoss", label: "Fertiliser handling loss (fraction)", step: "0.01" },
  { key: "fomTPerTCbg", label: "FOM tonnes per tonne CBG", step: "0.1" },
  { key: "priceCutoff", label: "Feedstock price cutoff (INR/t)" },
];

const LAND_FIELDS: { key: keyof InventoryConfig; label: string; step?: string }[] = [
  { key: "yardStackHeightM", label: "Feedstock stack height (m)", step: "0.1" },
  { key: "yardBulkDensity", label: "Feedstock bulk density (t/m³)", step: "0.01" },
  { key: "tankClearanceM", label: "Clearance around tanks (m)", step: "0.1" },
  { key: "machinePadM2", label: "Pad area per machine (m²)" },
  { key: "fomStorageDays", label: "FOM yard storage (days)" },
  { key: "roadPct", label: "Roads and circulation (fraction)", step: "0.01" },
  { key: "greenPct", label: "Green belt and setback (fraction)", step: "0.01" },
];

const EARTHWORK_FIELDS: { key: keyof InventoryConfig; label: string; step?: string }[] = [
  { key: "earthClearingInrM2", label: "Clearing and grubbing (INR/m²)" },
  { key: "earthCutFillDepthM", label: "Average cut-fill depth (m)", step: "0.05" },
  { key: "earthworkInrM3", label: "Earthwork (INR/m³)" },
  { key: "earthRoadInrM2", label: "Road formation (INR/m²)" },
  { key: "earthDisposalInrM3", label: "Surplus soil disposal (INR/m³)" },
  { key: "earthFoundationDepthM", label: "Foundation excavation depth (m)", step: "0.1" },
];

const PELLET_PRICE_FIELDS: { id: FeedId; label: string }[] = [
  { id: "sawdust", label: "Sawdust price (INR/t)" },
  { id: "bagasse", label: "Bagasse landed price (INR/t)" },
  { id: "cotton", label: "Cotton stalk landed price (INR/t)" },
  { id: "cane", label: "Cane trash landed price (INR/t)" },
  { id: "napier", label: "Napier price (INR/t)" },
];

const emptyDraft = (line: MachineLine): MachineSpec => ({
  id: "",
  name: "",
  line,
  capacity: 1,
  unit: "TPH",
  motorKw: 0,
  costLakh: 0,
  note: "",
  section: "Added machines",
  sizing: "feedTph",
  fixedCount: 1,
});

export function InventoryPage() {
  const { mode } = useData();
  const { inventory, setInventory, resetInventory } = useInventory();
  const [draft, setDraft] = useState<MachineSpec>(() => emptyDraft(mode === "pellet" ? "pellet" : "cbg"));

  const setNum = (key: keyof InventoryConfig, value: number) => {
    if (!Number.isFinite(value)) return;
    if (key === "maxDigesterM3") {
      setInventory({
        ...inventory,
        maxDigesterM3: value,
        machines: inventory.machines.map((machine) =>
          machine.id === "cbg-digester" ? { ...machine, capacity: value, unit: "m3" } : machine
        ),
      });
      return;
    }
    setInventory({ ...inventory, [key]: value });
  };

  const setMachine = (id: string, patch: Partial<MachineSpec>) => {
    const machines = inventory.machines.map((m) => (m.id === id ? { ...m, ...patch } : m));
    const digesterSize = id === "cbg-digester" && patch.capacity != null && patch.capacity > 1 ? patch.capacity : inventory.maxDigesterM3;
    setInventory({
      ...inventory,
      maxDigesterM3: digesterSize,
      machines,
    });
  };

  const visible = inventory.machines.filter((m) => {
    if (mode === "cbg") return m.line === "cbg";
    return m.line === "pellet" || m.line === "briquette" || m.line === "both";
  });
  const sections = [...new Set(visible.map((m) => m.section || "Added machines"))];

  const addMachine = () => {
    const name = draft.name.trim();
    if (!name) return;
    setInventory({
      ...inventory,
      machines: [
        ...inventory.machines,
        { ...draft, id: newMachineId(), name, sizing: draft.sizing === "builtin" ? "fixed" : draft.sizing },
      ],
    });
    setDraft(emptyDraft(mode === "pellet" ? "pellet" : "cbg"));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow="Inventory & Setting"
        title="Inventory & Setting"
        body="Edits here resize Technology Selection and Finance. Machine names, ratings, and the list itself can be changed. Values stay in this browser."
        action={
          <Button variant="secondary" onClick={resetInventory}>
            Reset inventory
          </Button>
        }
      />

      <Card>
        <CardHeader
          title="Process and finance settings"
          subtitle="These values size the plant, the land, and the cash figures."
        />
        <CardBody className="grid gap-3 md:grid-cols-3">
          {NUMBER_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input
                type="number"
                step={f.step || "1"}
                value={f.key === "labourLakhPerYear" ? crInput(inventory.labourLakhPerYear) : Number(inventory[f.key] as number)}
                onChange={(e) =>
                  setNum(f.key, f.key === "labourLakhPerYear" ? lakhFromCr(Number(e.target.value)) : Number(e.target.value))
                }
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

      {mode === "cbg" ? (
        <Card>
          <CardHeader
            title="CBG design yield"
            subtitle="Tonnes of CBG per tonne of wet feed. Technology Selection uses this yield to size feed intake and the digesters."
          />
          <CardBody className="grid gap-3 md:grid-cols-3">
            {FEEDS.filter((feed) => feed.cbg).map((feed) => (
              <Field key={feed.id} label={`${feed.label} (t CBG / t)`}>
                <Input
                  type="number"
                  step="0.001"
                  value={Number(plantYieldTPerT(inventory, feed.id).toFixed(4))}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    if (!Number.isFinite(value) || value <= 0) return;
                    setInventory({
                      ...inventory,
                      plantYields: { ...inventory.plantYields, [feed.id]: value },
                    });
                  }}
                />
              </Field>
            ))}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Land settings" subtitle="Technology Selection uses these to break the plot into yards, vessels, roads, and green belt." />
        <CardBody className="grid gap-3 md:grid-cols-3">
          {LAND_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input
                type="number"
                step={f.step || "1"}
                value={Number(inventory[f.key] as number)}
                onChange={(e) => setNum(f.key, Number(e.target.value))}
              />
            </Field>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Earthworks rates" subtitle="Earthworks Estimation uses these planning rates with the sized plot and vessel list." />
        <CardBody className="grid gap-3 md:grid-cols-3">
          {EARTHWORK_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <Input
                type="number"
                step={f.step || "1"}
                value={Number(inventory[f.key] as number)}
                onChange={(e) => setNum(f.key, Number(e.target.value))}
              />
            </Field>
          ))}
        </CardBody>
      </Card>

      {sections.map((section) => (
        <Card key={section}>
          <CardHeader
            title={section}
            subtitle={
              mode === "pellet"
                ? "Pellet and briquette machines in this section. Edit a row, or delete it from the plant design."
                : "CBG machines in this section. Edit a row, or delete it from the plant design."
            }
          />
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">Machine</th>
                  <th className="px-3 py-2">Section</th>
                  <th className="px-3 py-2">Capacity</th>
                  <th className="px-3 py-2">Unit</th>
                  <th className="px-3 py-2">Motor kW</th>
                  <th className="px-3 py-2">Cost, INR Cr</th>
                  <th className="px-3 py-2">Sizing</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {visible
                  .filter((m) => (m.section || "Added machines") === section)
                  .map((m) => (
                    <tr key={m.id} className="border-t border-line/60 align-top">
                      <td className="px-3 py-2">
                        <Input value={m.name} onChange={(e) => setMachine(m.id, { name: e.target.value })} />
                        <Input className="mt-1" value={m.note} onChange={(e) => setMachine(m.id, { note: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input value={m.section} onChange={(e) => setMachine(m.id, { section: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input type="number" step="0.1" value={m.capacity} onChange={(e) => setMachine(m.id, { capacity: Number(e.target.value) })} />
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">{m.unit}</td>
                      <td className="px-3 py-2">
                        <Input type="number" step="0.1" value={m.motorKw} onChange={(e) => setMachine(m.id, { motorKw: Number(e.target.value) })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input type="number" step="0.0001" value={crInput(m.costLakh)} onChange={(e) => setMachine(m.id, { costLakh: lakhFromCr(Number(e.target.value)) })} />
                      </td>
                      <td className="px-3 py-2">
                        {m.sizing === "builtin" ? (
                          <span className="text-xs text-muted">Process model</span>
                        ) : (
                          <div className="space-y-1">
                            <Select
                              value={m.sizing}
                              onChange={(e) => setMachine(m.id, { sizing: e.target.value as MachineSizing })}
                            >
                              <option value="feedTph">Feed rate</option>
                              <option value="outputTph">Output rate</option>
                              <option value="fixed">Fixed count</option>
                            </Select>
                            {m.sizing === "fixed" ? (
                              <Input
                                type="number"
                                min={1}
                                value={m.fixedCount}
                                onChange={(e) => setMachine(m.id, { fixedCount: Number(e.target.value) })}
                              />
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Button
                          variant="danger"
                          onClick={() =>
                            setInventory({
                              ...inventory,
                              machines: inventory.machines.filter((row) => row.id !== m.id),
                            })
                          }
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      ))}

      <Card>
        <CardHeader title="Add machine" subtitle="Added machines are sized from feed rate, output rate, or a fixed count, and appear on Technology Selection." />
        <CardBody className="grid gap-3 md:grid-cols-4">
          <Field label="Name">
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label="Section">
            <Input value={draft.section} onChange={(e) => setDraft({ ...draft, section: e.target.value })} />
          </Field>
          <Field label="Line">
            <Select value={draft.line} onChange={(e) => setDraft({ ...draft, line: e.target.value as MachineLine })}>
              <option value="cbg">CBG</option>
              <option value="pellet">Pellets</option>
              <option value="briquette">Briquettes</option>
              <option value="both">Pellets and briquettes</option>
            </Select>
          </Field>
          <Field label="Sizing">
            <Select value={draft.sizing} onChange={(e) => setDraft({ ...draft, sizing: e.target.value as MachineSizing })}>
              <option value="feedTph">Feed rate</option>
              <option value="outputTph">Output rate</option>
              <option value="fixed">Fixed count</option>
            </Select>
          </Field>
          <Field label="Capacity">
            <Input type="number" step="0.1" value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })} />
          </Field>
          <Field label="Unit">
            <Select value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as MachineUnit })}>
              <option value="TPH">TPH</option>
              <option value="m3">m³</option>
              <option value="Nm3/h">Nm³/h</option>
              <option value="kW">kW</option>
            </Select>
          </Field>
          <Field label="Motor kW">
            <Input type="number" step="0.1" value={draft.motorKw} onChange={(e) => setDraft({ ...draft, motorKw: Number(e.target.value) })} />
          </Field>
          <Field label="Cost, INR Cr">
            <Input type="number" step="0.0001" value={crInput(draft.costLakh)} onChange={(e) => setDraft({ ...draft, costLakh: lakhFromCr(Number(e.target.value)) })} />
          </Field>
          <Field label="Fixed count">
            <Input type="number" min={1} value={draft.fixedCount} onChange={(e) => setDraft({ ...draft, fixedCount: Number(e.target.value) })} />
          </Field>
          <Field label="Note">
            <Input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </Field>
          <div className="flex items-end">
            <Button variant="primary" onClick={addMachine}>
              Add machine
            </Button>
          </div>
        </CardBody>
      </Card>

      <ThresholdsPage />
    </div>
  );
}
