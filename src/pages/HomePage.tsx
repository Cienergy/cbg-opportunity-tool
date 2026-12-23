import { Link } from "react-router-dom";
import {
  ArrowRight,
  Factory,
  IndianRupee,
  LandPlot,
  Leaf,
  MapPinned,
  Sprout,
} from "lucide-react";
import { PLATFORM_MODULES } from "../lib/modules";
import { useData } from "../lib/DataContext";
import { locationHref, useSite } from "../lib/SiteContext";
import { cn } from "../lib/utils";

const MODULE_ICONS = {
  feedstock: Sprout,
  site: MapPinned,
  technology: Factory,
  finance: IndianRupee,
  earthworks: LandPlot,
  carbon: Leaf,
} as const;

const MODULE_HINT: Record<string, string> = {
  feedstock: "Surplus by district",
  site: "Scan, then read a PIN",
  technology: "Machines, land, utilities",
  finance: "Capex, subsidy, payback",
  earthworks: "Clearing and site works",
  carbon: "Coming soon",
};

const STEPS = [
  { n: "1", title: "Catchment", hint: "Site and feedstock", to: "/location", icon: MapPinned },
  { n: "2", title: "Plant", hint: "Technology and land", to: "/technology", icon: Factory },
  { n: "3", title: "Case", hint: "Finance and earthworks", to: "/finance", icon: IndianRupee },
];

export function HomePage() {
  const { mode, ensureDataset } = useData();
  const { site } = useSite();
  const business = mode === "pellet" ? "Pellets and briquettes" : "Compressed biogas";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <section className="relative overflow-hidden rounded-[28px] border border-line/70 bg-card/95 px-4 py-6 sm:px-6 sm:py-8 md:px-8 md:py-9">
        <div className="canopy-home-field pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-80" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-mist px-2.5 py-1 text-[11px] font-semibold text-navy">{business}</span>
          {site ? (
            <Link
              to={locationHref(site)}
              className="rounded-full border border-line/80 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-leaf"
            >
              {site.label} · {site.radiusKm} km
            </Link>
          ) : null}
        </div>
        <h1 className="relative mt-4 max-w-xl font-display text-3xl font-semibold tracking-tight text-navy sm:text-4xl md:text-5xl">
          Bioenergy Intelligence Platform
        </h1>
        <p className="relative mt-3 max-w-md text-base text-navy/80">Find a site, size the plant, and read the case.</p>
        <Link
          to="/location"
          onMouseEnter={() => ensureDataset()}
          className="relative mt-6 inline-flex max-w-full items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white"
        >
          Start with a location
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <Link
              key={step.n}
              to={step.to}
              onMouseEnter={() => ensureDataset()}
              className="flex items-center gap-4 rounded-2xl border border-line/70 bg-card/90 px-4 py-4 transition hover:border-leaf/40 hover:bg-white"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-mist text-navy">
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold tracking-[0.14em] text-leaf">0{step.n}</span>
                <span className="mt-0.5 block font-display text-xl font-semibold text-navy">{step.title}</span>
                <span className="mt-0.5 block text-xs text-muted">{step.hint}</span>
              </span>
            </Link>
          );
        })}
      </section>

      <section>
        <h2 className="mb-3 font-display text-2xl font-semibold text-navy">Modules</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PLATFORM_MODULES.map((mod) => {
            const Icon = MODULE_ICONS[mod.id as keyof typeof MODULE_ICONS];
            return (
              <Link
                key={mod.id}
                to={mod.to}
                onMouseEnter={() => ensureDataset()}
                className={cn(
                  "group flex min-h-[148px] flex-col rounded-2xl border border-line/70 bg-card/90 p-5 transition hover:border-leaf/40 hover:bg-white",
                  mod.pending && "opacity-80"
                )}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  {mod.pending ? (
                    <span className="rounded-full bg-watch-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-watch">
                      Soon
                    </span>
                  ) : (
                    <ArrowRight className="h-4 w-4 text-muted transition group-hover:text-leaf" />
                  )}
                </span>
                <span className="mt-4 block font-display text-xl font-semibold leading-tight text-navy">{mod.navLabel}</span>
                <span className="mt-1 block text-sm text-muted">{MODULE_HINT[mod.id]}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
