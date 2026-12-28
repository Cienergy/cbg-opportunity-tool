import { useEffect, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button, Field, Input, Select } from "../components/ui";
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
import { cn, crInput, lakhFromCr } from "../lib/utils";
import { ThresholdsPage } from "./ThresholdsPage";

type NumField = { key: keyof InventoryConfig; label: string; step?: string };

const NUMBER_FIELDS: NumField[] = [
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

const PROCESS_GROUPS: { id: string; title: string; note: string; keys: (keyof InventoryConfig)[] }[] = [
  {
    id: "operating",
    title: "Operating hours",
    note: "Days and hours each line runs in a year.",
    keys: ["cbgDays", "pelletDays", "pelletHours", "briquetteHours"],
  },
  {
    id: "digestion",
    title: "Digestion and gas",
    note: "Sizes digesters and gas storage, and converts raw biogas to CBG.",
    keys: ["cbgDensity", "digesterTs", "hrtStrawDays", "hrtWetDays", "digesterFill", "maxDigesterM3", "gasStorageHours", "rawToCbgFactor"],
  },
  {
    id: "feed",
    title: "Feed, moisture and storage",
    note: "MSW recovery, target moisture and how many days of stock the yard holds.",
    keys: ["organicFraction", "mswCollection", "pelletTargetMoisture", "briquetteTargetMoisture", "rawStorageDays", "finishedStorageDays"],
  },
  {
    id: "costs",
    title: "Costs and prices",
    note: "Feeds the Finance page: tariffs, labour, civil share, product prices and the feed price cutoff.",
    keys: [
      "powerTariff",
      "loadFactor",
      "labourLakhPerYear",
      "civilPct",
      "cbgPricePerKg",
      "pelletPricePerT",
      "briquettePricePerT",
      "fomPricePerT",
      "lfomPricePerT",
      "handlingLoss",
      "fomTPerTCbg",
      "priceCutoff",
    ],
  },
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
  const [query, setQuery] = useState("");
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

  const q = query.trim().toLowerCase();
  const match = (...texts: (string | null | undefined)[]) => !q || texts.some((t) => (t || "").toLowerCase().includes(q));

  const numField = (f: NumField) => (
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
  );

  const fieldSections: SettingsSection[] = [
    ...PROCESS_GROUPS.map((g) => {
      const fields = g.keys
        .map((key) => NUMBER_FIELDS.find((f) => f.key === key))
        .filter((f): f is NumField => Boolean(f) && match(f!.label));
      const prices = g.id === "costs" ? PELLET_PRICE_FIELDS.filter((f) => match(f.label)) : [];
      return {
        id: g.id,
        group: "Plant settings",
        title: g.title,
        note: g.note,
        count: fields.length + prices.length,
        body: (
          <>
            {fields.map(numField)}
            {prices.map((f) => (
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
          </>
        ),
      };
    }),
    ...(mode === "cbg"
      ? (() => {
          const feeds = FEEDS.filter((feed) => feed.cbg && match(`${feed.label} (t CBG / t)`, "yield"));
          return [
            {
              id: "yield",
              group: "Plant settings",
              title: "CBG design yield",
              note: "Tonnes of CBG per tonne of wet feed. Technology Selection uses it to size feed intake and the digesters.",
              count: feeds.length,
              body: (
                <>
                  {feeds.map((feed) => (
                    <Field key={feed.id} label={`${feed.label} (t CBG / t)`}>
                      <Input
                        type="number"
                        step="0.001"
                        value={Number(plantYieldTPerT(inventory, feed.id).toFixed(4))}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          if (!Number.isFinite(value) || value <= 0) return;
                          setInventory({ ...inventory, plantYields: { ...inventory.plantYields, [feed.id]: value } });
                        }}
                      />
                    </Field>
                  ))}
                </>
              ),
            },
          ];
        })()
      : []),
    {
      id: "land",
      group: "Plant settings",
      title: "Land",
      note: "Breaks the plot into yards, vessels, roads and green belt on Technology Selection.",
      count: LAND_FIELDS.filter((f) => match(f.label)).length,
      body: <>{LAND_FIELDS.filter((f) => match(f.label)).map(numField)}</>,
    },
    {
      id: "earthworks",
      group: "Plant settings",
      title: "Earthworks rates",
      note: "Planning rates Earthworks Estimation will apply to the sized plot and vessel list.",
      count: EARTHWORK_FIELDS.filter((f) => match(f.label)).length,
      body: <>{EARTHWORK_FIELDS.filter((f) => match(f.label)).map(numField)}</>,
    },
  ];

  const machineSections = sections.map((section) => ({
    id: `machines-${section.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title: section,
    rows: visible.filter((m) => (m.section || "Added machines") === section && match(m.name, m.note, section)),
  }));
  const showAdd = match("add machine");
  const showGates = match("screening gates", "demand", "biomass", "pipeline", "competition", "weights");

  const nav = [
    ...fieldSections.filter((sec) => sec.count > 0).map((sec) => ({ id: sec.id, group: sec.group, title: sec.title, count: sec.count })),
    ...machineSections
      .filter((sec) => sec.rows.length > 0)
      .map((sec) => ({ id: sec.id, group: "Machines", title: sec.title, count: sec.rows.length })),
    ...(showAdd ? [{ id: "add-machine", group: "Machines", title: "Add machine", count: 0 }] : []),
    ...(showGates ? [{ id: "screening", group: "Screening", title: "Screening gates", count: 0 }] : []),
  ];
  const navKey = nav.map((n) => n.id).join("|");

  return (
    <InventoryLayout
      nav={nav}
      navKey={navKey}
      query={query}
      onQuery={setQuery}
      onReset={resetInventory}
      empty={!nav.length}
    >
      {fieldSections
        .filter((sec) => sec.count > 0)
        .map((sec) => (
          <SettingsPanel key={sec.id} id={sec.id} title={sec.title} note={sec.note}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{sec.body}</div>
          </SettingsPanel>
        ))}

      {machineSections
        .filter((sec) => sec.rows.length > 0)
        .map((sec) => (
          <SettingsPanel
            key={sec.id}
            id={sec.id}
            title={sec.title}
            note={
              mode === "pellet"
                ? "Pellet and briquette machines in this section. Edit a row, or delete it from the plant design."
                : "CBG machines in this section. Edit a row, or delete it from the plant design."
            }
          >
            <div className="-mx-4 overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-3 py-2">Machine</th>
                    <th className="px-3 py-2">Section</th>
                    <th className="px-3 py-2">Capacity</th>
                    <th className="px-3 py-2">Unit</th>
                    <th className="px-3 py-2">Motor kW</th>
                    <th className="px-3 py-2">Cost, INR Cr</th>
                    <th className="px-3 py-2">Sizing</th>
                    <th className="px-3 py-2">
                      <span className="sr-only">Delete</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sec.rows.map((m) => (
                    <tr key={m.id} className="border-t border-line/60 align-top">
                      <td className="px-3 py-2">
                        <Input aria-label="Machine name" value={m.name} onChange={(e) => setMachine(m.id, { name: e.target.value })} />
                        <Input aria-label="Note" className="mt-1" value={m.note} onChange={(e) => setMachine(m.id, { note: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label="Section" value={m.section} onChange={(e) => setMachine(m.id, { section: e.target.value })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label="Capacity" type="number" step="0.1" value={m.capacity} onChange={(e) => setMachine(m.id, { capacity: Number(e.target.value) })} />
                      </td>
                      <td className="px-3 py-2 text-xs text-muted">{m.unit}</td>
                      <td className="px-3 py-2">
                        <Input aria-label="Motor kW" type="number" step="0.1" value={m.motorKw} onChange={(e) => setMachine(m.id, { motorKw: Number(e.target.value) })} />
                      </td>
                      <td className="px-3 py-2">
                        <Input aria-label="Cost, INR Cr" type="number" step="0.0001" value={crInput(m.costLakh)} onChange={(e) => setMachine(m.id, { costLakh: lakhFromCr(Number(e.target.value)) })} />
                      </td>
                      <td className="px-3 py-2">
                        {m.sizing === "builtin" ? (
                          <span className="text-xs text-muted">Process model</span>
                        ) : (
                          <div className="space-y-1">
                            <Select aria-label="Sizing" value={m.sizing} onChange={(e) => setMachine(m.id, { sizing: e.target.value as MachineSizing })}>
                              <option value="feedTph">Feed rate</option>
                              <option value="outputTph">Output rate</option>
                              <option value="fixed">Fixed count</option>
                            </Select>
                            {m.sizing === "fixed" ? (
                              <Input aria-label="Fixed count" type="number" min={1} value={m.fixedCount} onChange={(e) => setMachine(m.id, { fixedCount: Number(e.target.value) })} />
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Button
                          variant="danger"
                          aria-label={`Delete ${m.name}`}
                          onClick={() => setInventory({ ...inventory, machines: inventory.machines.filter((row) => row.id !== m.id) })}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SettingsPanel>
        ))}

      {showAdd ? (
        <SettingsPanel
          id="add-machine"
          title="Add machine"
          note="Added machines are sized from feed rate, output rate, or a fixed count, and appear on Technology Selection."
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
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
          </div>
        </SettingsPanel>
      ) : null}

      {showGates ? (
        <SettingsPanel id="screening" title="Screening gates" note="Cut-offs and pillar weights the optimizer and suitability checks use.">
          <ThresholdsPage />
        </SettingsPanel>
      ) : null}
    </InventoryLayout>
  );
}

type SettingsSection = { id: string; group: string; title: string; note: string; count: number; body: ReactNode };
type NavItem = { id: string; group: string; title: string; count: number };

function SettingsPanel({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      data-settings-section
      className="scroll-mt-[calc(var(--desk-header,78px)+16px)] rounded-2xl border border-line/80 bg-card/90 p-4 shadow-[0_1px_0_rgba(20,36,26,0.04)]"
    >
      <h2 className="text-base font-semibold tracking-tight text-navy">{title}</h2>
      {note ? <p className="mt-0.5 text-xs text-muted">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function InventoryLayout({
  nav,
  navKey,
  query,
  onQuery,
  onReset,
  empty,
  children,
}: {
  nav: NavItem[];
  navKey: string;
  query: string;
  onQuery: (q: string) => void;
  onReset: () => void;
  empty: boolean;
  children: ReactNode;
}) {
  const [active, setActive] = useState<string>("");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = [...document.querySelectorAll<HTMLElement>("[data-settings-section]")];
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [navKey]);

  const groups = [...new Set(nav.map((n) => n.group))];
  const current = active || nav[0]?.id;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="animate-rise flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">Plant Technology</div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-navy">Inventory & Setting</h1>
          <p className="mt-1 text-sm text-muted">
            Edits here resize Technology Selection and Finance. Values stay in this browser.
          </p>
        </div>
        <Button variant="secondary" className="rounded-full" onClick={onReset}>
          Reset inventory
        </Button>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="min-w-0 lg:sticky lg:top-[calc(var(--desk-header,78px)+16px)] lg:max-h-[calc(100dvh-var(--desk-header,78px)-32px)] lg:self-start lg:overflow-y-auto"
        >
          <label className="relative block">
            <span className="sr-only">Find a setting</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Find a setting"
              className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-8 text-sm text-navy outline-none focus:border-leaf"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onQuery("")}
                className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-navy"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </label>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] lg:block lg:space-y-3 lg:overflow-visible">
            {groups.map((group) => (
              <div key={group} className="contents lg:block">
                <div className="hidden px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted lg:block">{group}</div>
                <ul className="contents lg:block lg:space-y-0.5">
                  {nav
                    .filter((n) => n.group === group)
                    .map((n) => (
                      <li key={n.id} className="shrink-0">
                        <a
                          href={`#${n.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            document.getElementById(n.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                            setActive(n.id);
                          }}
                          aria-current={current === n.id ? "location" : undefined}
                          className={cn(
                            "flex items-center justify-between gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] transition lg:rounded-lg lg:border-transparent lg:py-1.5",
                            current === n.id
                              ? "border-navy bg-navy text-white lg:bg-mist lg:text-navy lg:ring-1 lg:ring-leaf/40"
                              : "border-line bg-white/70 text-navy hover:bg-mist lg:bg-transparent"
                          )}
                        >
                          <span className="truncate">{n.title}</span>
                          {n.count ? <span className={cn("text-[11px] tabular", current === n.id ? "text-white/80 lg:text-muted" : "text-muted")}>{n.count}</span> : null}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="min-w-0 space-y-4">
          {empty ? (
            <div className="rounded-2xl border border-dashed border-line bg-card/70 px-4 py-10 text-center text-sm text-muted">
              No settings match "{query}".
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}
