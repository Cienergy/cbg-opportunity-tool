import { Link, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { DprExportButton } from "../components/DprExportButton";
import { locationHref, siteId, useSite } from "../lib/SiteContext";
import { cn } from "../lib/utils";

export function HomePage() {
  const { pins, site, activateSite } = useSite();
  const navigate = useNavigate();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <section className="rounded-[28px] border border-line/70 bg-card/95 px-5 py-6 md:px-7">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-leaf">Cienergy</div>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-navy md:text-4xl">
          Bioenergy Intelligence Platform
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-navy/80">
          Pin up to three locations. Location Suitability reads one point. Site Selection Optimizer finds talukas. Technology and finance follow the active pin.
        </p>
        {pins.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {pins.map((pin) => {
              const id = siteId(pin);
              const on = site ? siteId(site) === id : false;
              return (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                    on ? "border-navy bg-navy text-white" : "border-line bg-white text-navy"
                  )}
                  onClick={() => {
                    activateSite(id);
                    navigate(locationHref(pin));
                  }}
                >
                  {pin.label} · {pin.radiusKm} km
                </button>
              );
            })}
            {pins.length > 1 ? (
              <Link to="/compare" className="text-xs font-semibold text-leaf">
                Compare
              </Link>
            ) : null}
            <DprExportButton compact />
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted">No location is pinned yet.</p>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-line/70 bg-card/95 p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">Independent</div>
          <h2 className="mt-2 font-display text-2xl font-semibold text-navy">Location Suitability</h2>
          <p className="mt-2 text-sm text-muted">
            Choose a point and read feedstock, demand, competition, and cultivation for that location.
          </p>
          <Link to="/suitability/feedstock" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-leaf">
            Open Location Suitability
            <ArrowRight className="h-4 w-4" />
          </Link>
        </article>
        <article className="rounded-2xl border border-line/70 bg-card/95 p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">Independent</div>
          <h2 className="mt-2 font-display text-2xl font-semibold text-navy">Site Selection Optimizer</h2>
          <p className="mt-2 text-sm text-muted">
            Choose a state and district, then rank talukas that match the feedstock and competition need.
          </p>
          <Link to="/scan" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-leaf">
            Open Site Selection Optimizer
            <ArrowRight className="h-4 w-4" />
          </Link>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-2xl border border-line/70 bg-white/70 p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">After a pin</div>
          <h2 className="mt-2 font-display text-xl font-semibold text-navy">Plant Technology</h2>
          <p className="mt-2 text-sm text-muted">Machines, land, and utilities follow the active pinned location.</p>
          <Link to="/technology" className="mt-3 inline-flex text-sm font-semibold text-leaf">Open technology</Link>
        </article>
        <article className="rounded-2xl border border-line/70 bg-white/70 p-5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">After a pin</div>
          <h2 className="mt-2 font-display text-xl font-semibold text-navy">Financial Modelling</h2>
          <p className="mt-2 text-sm text-muted">Capex, subsidy, and payback follow that same pinned location.</p>
          <Link to="/finance" className="mt-3 inline-flex text-sm font-semibold text-leaf">Open finance</Link>
        </article>
      </section>

      <p className="text-xs text-muted">Earthworks and Carbon stay marked Soon until those modules are opened.</p>
    </div>
  );
}
