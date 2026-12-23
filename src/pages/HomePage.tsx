import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PLATFORM_MODULES } from "../lib/modules";
import { useData } from "../lib/DataContext";
import { locationHref, useSite } from "../lib/SiteContext";

const STEPS = [
  {
    n: "01",
    title: "Choose the catchment",
    body: "Scan talukas or open a PIN. The platform reads feedstock, competition, gas demand, and cultivation for that radius.",
    to: "/location",
    label: "Open Location",
  },
  {
    n: "02",
    title: "Size the plant",
    body: "Plant Technology Selection follows the selected location and turns the feed mix into output, machines, land, and utilities.",
    to: "/technology",
    label: "Open Technology",
  },
  {
    n: "03",
    title: "Read the case",
    body: "Financial Modelling and Earthworks use the same plant. Capex, subsidy, payback, and site works stay tied to that location.",
    to: "/finance",
    label: "Open Finance",
  },
];

export function HomePage() {
  const { meta, mode, ensureDataset } = useData();
  const { site } = useSite();
  const business = mode === "pellet" ? "pellets and briquettes" : "compressed biogas";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <section className="overflow-hidden rounded-[28px] border border-line/70 bg-card/90">
        <div className="grid gap-8 px-6 py-8 md:grid-cols-[minmax(0,1.4fr)_minmax(240px,0.8fr)] md:px-8 md:py-10">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-leaf">Cienergy</div>
            <h1 className="mt-2 max-w-xl font-display text-4xl font-semibold tracking-tight text-navy md:text-5xl">
              Bioenergy Intelligence Platform
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-navy/80">
              Screen a biomass site in India, size the {business} plant, and read the cost, returns, and earthworks for that location.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/location"
                onMouseEnter={() => ensureDataset()}
                className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white"
              >
                Start with a location
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/scan"
                onMouseEnter={() => ensureDataset()}
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-white/80 px-4 py-2.5 text-sm font-semibold text-navy"
              >
                Scan talukas
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-line/70 bg-white/70 p-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">How a case stays together</div>
            <ol className="mt-4 space-y-3 text-sm text-navy">
              <li>1. Pick CBG or pellets in the navigation panel.</li>
              <li>2. Select a district, taluka, or PIN.</li>
              <li>3. Technology, finance, and earthworks follow that location.</li>
            </ol>
            <div className="mt-5 border-t border-line/70 pt-4 text-xs text-muted">
              {meta ? `${meta.districtCount} districts · ${meta.talukaCount ?? 0} talukas` : "Loading coverage…"}
              {site ? (
                <div className="mt-2">
                  Current location:{" "}
                  <Link to={locationHref(site)} className="font-semibold text-leaf">
                    {site.label} · {site.district} · {site.radiusKm} km
                  </Link>
                </div>
              ) : (
                <div className="mt-2">No location selected yet.</div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="font-display text-2xl font-semibold text-navy">Three steps through the tool</h2>
          <p className="mt-1 text-sm text-muted">Each step uses the location chosen in the previous one.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {STEPS.map((step) => (
            <article key={step.n} className="rounded-2xl border border-line/70 bg-card/90 p-5">
              <div className="text-[11px] font-semibold tracking-[0.14em] text-leaf">{step.n}</div>
              <h3 className="mt-2 font-display text-xl font-semibold text-navy">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              <Link
                to={step.to}
                onMouseEnter={() => ensureDataset()}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-leaf"
              >
                {step.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="font-display text-2xl font-semibold text-navy">Modules</h2>
          <p className="mt-1 text-sm text-muted">Open a module from here or from the navigation panel. Each module holds its own sections.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {PLATFORM_MODULES.map((mod, index) => (
            <article key={mod.id} className="flex flex-col rounded-2xl border border-line/70 bg-card/90 p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="text-[11px] font-semibold tracking-[0.14em] text-muted">
                  {String(index + 1).padStart(2, "0")}
                </div>
                {mod.pending ? (
                  <span className="rounded-full bg-watch-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-watch">
                    Pending
                  </span>
                ) : null}
              </div>
              <h3 className="mt-2 font-display text-xl font-semibold text-navy">{mod.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{mod.outcome}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {mod.sections.map((section) => (
                  <Link
                    key={section.to}
                    to={section.to}
                    onMouseEnter={() => ensureDataset()}
                    className="rounded-lg border border-line/80 bg-white/80 px-2.5 py-1 text-xs font-semibold text-navy hover:border-leaf/40"
                  >
                    {section.label}
                  </Link>
                ))}
              </div>
              <Link
                to={mod.to}
                onMouseEnter={() => ensureDataset()}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-leaf"
              >
                Open {mod.navLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
