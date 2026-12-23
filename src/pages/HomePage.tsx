import { Link } from "react-router-dom";
import { ArrowRight, Factory, IndianRupee, MapPinned, Sprout, type LucideIcon } from "lucide-react";
import { useData } from "../lib/DataContext";

function count(value: number | undefined) {
  return value == null ? "—" : value.toLocaleString("en-IN");
}

function ModuleCard({
  to,
  index,
  title,
  body,
  action,
  icon: Icon,
  warm,
  quiet,
}: {
  to: string;
  index: string;
  title: string;
  body: string;
  action: string;
  icon: LucideIcon;
  warm: () => void;
  quiet?: boolean;
}) {
  return (
    <Link
      to={to}
      onMouseEnter={warm}
      onFocus={warm}
      className={
        quiet
          ? "group flex h-full flex-col rounded-[22px] border border-line/60 bg-white/75 p-5 transition hover:border-leaf/40 hover:bg-white"
          : "group flex h-full flex-col rounded-[26px] border border-line/70 bg-[#f7fbf8] p-5 shadow-[0_10px_30px_rgba(20,36,26,0.04)] transition hover:border-leaf/45 hover:bg-white md:p-6"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-navy">
          <Icon className="h-5 w-5" />
        </span>
        <span className="font-display text-sm tracking-[0.16em] text-leaf">{index}</span>
      </div>
      <h2 className={`mt-5 font-display font-semibold text-navy ${quiet ? "text-xl" : "text-2xl"}`}>{title}</h2>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{body}</p>
      <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-leaf">
        {action}
        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-2">
      <section className="animate-rise relative overflow-hidden rounded-[30px] bg-[#14241a] text-[#f4faf6] shadow-[0_30px_80px_rgba(20,36,26,0.24)] ring-1 ring-white/10">
        <div className="canopy-home-field pointer-events-none absolute inset-y-0 right-0 w-[72%] opacity-90" aria-hidden />
        <div className="relative grid gap-8 px-5 py-8 md:px-9 md:py-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(250px,0.7fr)] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#b7d4c2]">
              <span>Cienergy</span>
              <span className="h-1 w-1 rounded-full bg-[#7cb892]" />
              <span>{modeLabel}</span>
            </div>
            <h1 className="mt-4 max-w-xl font-display text-[2.25rem] font-semibold leading-[1.02] tracking-tight md:text-[3.25rem]">
              Bioenergy Intelligence Platform
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#d7ebe0] md:text-[15px]">
              Read one location, rank talukas, then size the plant and the finance.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link
                to="/suitability/feedstock"
                onMouseEnter={warm}
                onFocus={warm}
                className="inline-flex items-center gap-2 rounded-full bg-[#f4faf6] px-4 py-2.5 text-sm font-semibold text-[#14241a] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]"
              >
                Read a location
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/scan"
                onMouseEnter={warm}
                onFocus={warm}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-[#f4faf6] transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]"
              >
                Find talukas
              </Link>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/12 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            {figures.map(([label, value]) => (
              <div key={label} className="bg-[#14241a]/78 px-4 py-4 backdrop-blur-[2px]">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#b7d4c2]">{label}</dt>
                <dd className="mt-1.5 font-display text-[1.85rem] font-semibold leading-none tabular-nums text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {datasetDate ? (
          <div className="relative border-t border-white/10 px-5 py-2.5 text-[11px] tracking-wide text-[#b7d4c2] md:px-9">
            Dataset {datasetDate}
            {meta?.locationStateCount ? ` · Taluka maps for ${meta.locationStateCount} states` : ""}
          </div>
        ) : null}
      </section>

      <section className="animate-rise stagger-1 grid gap-4 lg:grid-cols-2">
        <ModuleCard
          to="/suitability/feedstock"
          index="01"
          title="Location Suitability"
          body="Feedstock, demand, competition, and cultivation for one taluka and the radius around it."
          action="Open suitability"
          icon={Sprout}
          warm={warm}
        />
        <ModuleCard
          to="/scan"
          index="02"
          title="Site Selection Optimizer"
          body="Rank talukas in a state and district against the feedstock and competition need."
          action="Open optimizer"
          icon={MapPinned}
          warm={warm}
        />
      </section>

      <section className="animate-rise stagger-2 grid gap-4 md:grid-cols-2">
        <ModuleCard
          to="/technology"
          index="03"
          title="Plant Technology"
          body="Machines, land, and utilities for the selected location."
          action="Open technology"
          icon={Factory}
          warm={warm}
          quiet
        />
        <ModuleCard
          to="/finance"
          index="04"
          title="Financial Modelling"
          body="Capex, subsidy, and payback for that same location."
          action="Open finance"
          icon={IndianRupee}
          warm={warm}
          quiet
        />
      </section>
    </div>
  );
}
