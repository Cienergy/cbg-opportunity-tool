import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Factory, IndianRupee, MapPinned, Sprout } from "lucide-react";
import { useData } from "../lib/DataContext";
import { locationHref, siteId, useSite } from "../lib/SiteContext";
import { cn } from "../lib/utils";

function count(value: number | undefined) {
  return value == null ? "—" : value.toLocaleString("en-IN");
}

export function HomePage() {
  const { pins, site, activateSite } = useSite();
  const { meta, generatedAt, mode, ensureDataset } = useData();
  const navigate = useNavigate();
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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-3">
      <section className="animate-rise relative overflow-hidden rounded-[28px] bg-[#14241a] text-[#f4faf6] shadow-[0_28px_70px_rgba(20,36,26,0.22)] ring-1 ring-white/10">
        <div className="canopy-home-field pointer-events-none absolute inset-y-0 right-0 w-[70%] opacity-90" aria-hidden />
        <div className="relative grid gap-8 px-5 py-7 md:px-8 md:py-9 lg:grid-cols-[minmax(0,1.3fr)_minmax(250px,0.72fr)] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#b7d4c2]">
              <span>Cienergy</span>
              <span className="h-1 w-1 rounded-full bg-[#7cb892]" />
              <span>{modeLabel}</span>
            </div>
            <h1 className="mt-4 max-w-xl font-display text-[2.2rem] font-semibold leading-[1.04] tracking-tight md:text-[3.15rem]">
              Bioenergy Intelligence Platform
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#d7ebe0] md:text-[15px]">
              Read one location, rank talukas, then size the plant and the finance from the pin you keep.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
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
              <div key={label} className="bg-[#14241a]/78 px-4 py-3.5 backdrop-blur-[2px]">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#b7d4c2]">{label}</dt>
                <dd className="mt-1 font-display text-[1.7rem] font-semibold leading-none tabular-nums text-white">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {datasetDate ? (
          <div className="relative border-t border-white/10 px-5 py-2.5 text-[11px] text-[#b7d4c2] md:px-8">
            Dataset {datasetDate}
            {meta?.locationStateCount ? ` · Taluka maps for ${meta.locationStateCount} states` : ""}
          </div>
        ) : null}
      </section>

      <section className="animate-rise stagger-1 rounded-[24px] border border-line/70 bg-[#f7fbf8]/95 px-4 py-4 md:px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-leaf">Pinned locations</div>
            <p className="mt-1 text-sm text-navy">
              {site
                ? `Active pin: ${[site.label, site.taluka && site.taluka !== site.label ? site.taluka : null, site.district].filter(Boolean).join(", ")}`
                : "Pin up to three locations. Technology and finance follow the active pin."}
            </p>
          </div>
          {pins.length > 1 ? (
            <Link to="/compare" className="text-sm font-semibold text-leaf hover:text-navy">
              Compare pins
            </Link>
          ) : null}
        </div>
        {pins.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {pins.map((pin) => {
              const id = siteId(pin);
              const on = site ? siteId(site) === id : false;
              return (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    on ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-leaf/50"
                  )}
                  onClick={() => {
                    activateSite(id);
                    navigate(locationHref(pin));
                  }}
                >
                  {pin.label}
                  {pin.taluka && pin.taluka !== pin.label ? ` · ${pin.taluka}` : ""} · {pin.radiusKm} km
                </button>
              );
            })}
          </div>
        ) : (
          <Link
            to="/suitability/feedstock"
            onMouseEnter={warm}
            className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-leaf hover:text-navy"
          >
            Pin a location
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Link
          to="/suitability/feedstock"
          onMouseEnter={warm}
          onFocus={warm}
          className="animate-rise stagger-2 group rounded-[24px] border border-line/70 bg-card p-5 shadow-[0_1px_0_rgba(20,36,26,0.03)] transition hover:border-leaf/45 hover:bg-white md:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-navy">
              <Sprout className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">Independent</span>
          </div>
          <h2 className="mt-5 font-display text-2xl font-semibold text-navy">Location Suitability</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            Feedstock, demand, competition, and cultivation for one taluka and the radius around it.
          </p>
          <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-leaf">
            Open suitability
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
          </span>
        </Link>
        <Link
          to="/scan"
          onMouseEnter={warm}
          onFocus={warm}
          className="animate-rise stagger-2 group rounded-[24px] border border-line/70 bg-card p-5 shadow-[0_1px_0_rgba(20,36,26,0.03)] transition hover:border-leaf/45 hover:bg-white md:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-navy">
              <MapPinned className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">Independent</span>
          </div>
          <h2 className="mt-5 font-display text-2xl font-semibold text-navy">Site Selection Optimizer</h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            Rank talukas in a state and district against the feedstock and competition need.
          </p>
          <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-leaf">
            Open optimizer
            <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
          </span>
        </Link>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Link
          to="/technology"
          onMouseEnter={warm}
          onFocus={warm}
          className="animate-rise stagger-3 group rounded-[24px] border border-line/60 bg-white/80 p-5 transition hover:border-leaf/40 hover:bg-white"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              <Factory className="h-4 w-4" />
              After a pin
            </span>
            <ArrowRight className="h-4 w-4 text-leaf transition group-hover:translate-x-0.5" />
          </div>
          <h2 className="mt-3 font-display text-xl font-semibold text-navy">Plant Technology</h2>
          <p className="mt-2 text-sm text-muted">Machines, land, and utilities for the active pin.</p>
        </Link>
        <Link
          to="/finance"
          onMouseEnter={warm}
          onFocus={warm}
          className="animate-rise stagger-3 group rounded-[24px] border border-line/60 bg-white/80 p-5 transition hover:border-leaf/40 hover:bg-white"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              <IndianRupee className="h-4 w-4" />
              After a pin
            </span>
            <ArrowRight className="h-4 w-4 text-leaf transition group-hover:translate-x-0.5" />
          </div>
          <h2 className="mt-3 font-display text-xl font-semibold text-navy">Financial Modelling</h2>
          <p className="mt-2 text-sm text-muted">Capex, subsidy, and payback for that same pin.</p>
        </Link>
      </section>

      <p className="px-1 text-xs text-muted">Earthworks and Carbon stay marked Soon.</p>
    </div>
  );
}
