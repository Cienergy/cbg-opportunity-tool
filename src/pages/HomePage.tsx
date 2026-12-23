import { Link } from "react-router-dom";
import { ArrowRight, Factory, IndianRupee, MapPinned, Sprout, type LucideIcon } from "lucide-react";
import { useData } from "../lib/DataContext";
import { cn } from "../lib/utils";

function count(value: number | undefined) {
  return value == null ? "—" : value.toLocaleString("en-IN");
}

const MODULES: {
  to: string;
  index: string;
  title: string;
  body: string;
  action: string;
  icon: LucideIcon;
}[] = [
  {
    to: "/suitability/feedstock",
    index: "01",
    title: "Location Suitability",
    body: "Feedstock, demand, competition, and cultivation for one taluka and the radius around it.",
    action: "Open suitability",
    icon: Sprout,
  },
  {
    to: "/scan",
    index: "02",
    title: "Site Selection Optimizer",
    body: "Rank talukas in a state and district against the feedstock and competition need.",
    action: "Open optimizer",
    icon: MapPinned,
  },
  {
    to: "/technology",
    index: "03",
    title: "Plant Technology",
    body: "Machines, land, and utilities for the selected location.",
    action: "Open technology",
    icon: Factory,
  },
  {
    to: "/finance",
    index: "04",
    title: "Financial Modelling",
    body: "Capex, subsidy, and payback for that same location.",
    action: "Open finance",
    icon: IndianRupee,
  },
];

export function HomePage() {
  const { meta, generatedAt, mode, ensureDataset } = useData();
  const pellet = mode === "pellet";
  const modeLabel = pellet ? "Pellets and briquettes" : "CBG";
  const datasetDate = generatedAt
    ? new Date(generatedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : null;
  const warm = () => ensureDataset();

  const figures = [
    ["States", count(meta?.stateCount)],
    ["Districts", count(meta?.districtCount)],
    ["Talukas", count(meta?.talukaCount)],
    pellet ? ["Pellet units", count(meta?.pelletUnitCount)] : ["CBG plants", count(meta?.plantCount)],
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-3">
      <section className="animate-rise relative overflow-hidden rounded-[28px] bg-[#122018] text-[#f4faf6] shadow-[0_28px_64px_rgba(18,32,24,0.2)]">
        <div className="canopy-home-field pointer-events-none absolute inset-y-0 right-0 w-[62%]" aria-hidden />
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[38%] bg-gradient-to-l from-[#122018] via-[#122018]/88 to-transparent min-[1400px]:block" aria-hidden />
        <div className="relative grid gap-8 px-5 py-8 md:px-10 md:py-11 min-[1400px]:grid-cols-[minmax(0,1.2fr)_minmax(250px,0.72fr)] min-[1400px]:items-end min-[1400px]:gap-12">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#b7d4c2]">
              <span>Cienergy</span>
              <span className="h-px w-5 bg-[#7cb892]/70" />
              <span>{modeLabel}</span>
            </div>
            <h1 className="mt-5 max-w-xl font-display text-[2.35rem] font-semibold leading-[0.98] tracking-tight md:text-[3.15rem]">
              Bioenergy Intelligence Platform
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#d5e8dc]">
              Read one location, rank talukas, then size the plant and the finance.
            </p>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <Link
                to="/suitability/feedstock"
                onMouseEnter={warm}
                onFocus={warm}
                className="inline-flex items-center gap-2 rounded-full bg-[#f4faf6] px-4 py-2.5 text-sm font-semibold text-[#122018] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]"
              >
                Read a location
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/scan"
                onMouseEnter={warm}
                onFocus={warm}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2.5 text-sm font-semibold text-[#f4faf6] transition hover:border-white/40 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]"
              >
                Find talukas
              </Link>
            </div>
          </div>

          <dl className="relative z-10 hidden min-[1400px]:block">
            {figures.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-6 border-t border-white/12 py-3.5 first:border-t-0 first:pt-0">
                <dt className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#b7d4c2]">{label}</dt>
                <dd className="font-display text-[2rem] font-semibold leading-none tabular-nums text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <dl className="relative grid grid-cols-2 border-t border-white/10 md:grid-cols-4 min-[1400px]:hidden">
          {figures.map(([label, value], index) => (
            <div
              key={label}
              className={cn(
                "px-5 py-4 md:px-6",
                index % 2 === 0 && "border-r border-white/10",
                index < 2 && "border-b border-white/10 md:border-b-0",
                index < 3 && "md:border-r md:border-white/10"
              )}
            >
              <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#b7d4c2]">{label}</dt>
              <dd className="mt-2 font-display text-[1.9rem] font-semibold leading-none tabular-nums text-white">{value}</dd>
            </div>
          ))}
        </dl>
        {datasetDate ? (
          <p className="relative border-t border-white/10 px-5 py-3 text-[11px] tracking-wide text-[#b7d4c2] md:px-10">
            Dataset {datasetDate}
            {meta?.locationStateCount ? ` · Taluka maps for ${meta.locationStateCount} states` : ""}
          </p>
        ) : null}
      </section>

      <section className="animate-rise stagger-1 overflow-hidden rounded-[28px] border border-[#d3e2d8] bg-[#f8fcf9] shadow-[0_18px_40px_rgba(18,32,24,0.045)]">
        <div className="flex items-end justify-between gap-4 border-b border-[#d3e2d8] px-5 py-4 md:px-7">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-navy">Modules</h2>
          <p className="hidden max-w-xs text-right text-sm leading-snug text-muted sm:block">
            One location carries through the desk.
          </p>
        </div>
        <div>
          {MODULES.map((mod, index) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.to}
                to={mod.to}
                onMouseEnter={warm}
                onFocus={warm}
                className={cn(
                  "group grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-start gap-3 px-5 py-5 transition hover:bg-white focus-visible:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-leaf md:grid-cols-[3rem_minmax(0,1fr)_auto] md:items-center md:gap-5 md:px-7 md:py-6",
                  index > 0 && "border-t border-[#d3e2d8]"
                )}
              >
                <span className="pt-1 font-display text-sm tracking-[0.14em] text-leaf md:pt-0">{mod.index}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0 text-navy/65" />
                    <span className="font-display text-xl font-semibold tracking-tight text-navy md:text-[1.4rem]">
                      {mod.title}
                    </span>
                  </span>
                  <span className="mt-1.5 block text-sm leading-relaxed text-muted">{mod.body}</span>
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-leaf md:mt-0">
                  <span className="hidden lg:inline">{mod.action}</span>
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
