import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "../components/ui";
import { useData } from "../lib/DataContext";
import { cn } from "../lib/utils";

const tools = [
  {
    to: "/scan",
    title: "Scan",
    body: "Find suitable taluka centres in any state with biomass, pipeline and radius filters.",
  },
  {
    to: "/location",
    title: "Location",
    body: "Drop a PIN or enter coordinates and analyse surplus around that point.",
  },
  {
    to: "/district",
    title: "District",
    body: "Open district-level data and C–A–P–S: Cultivate · Aggregate · Process · Sell.",
  },
] as const;

export function HomePage() {
  const { data, mode, setMode, loading } = useData();
  const isPellet = mode === "pellet";

  return (
    <div className="relative min-w-0 overflow-x-hidden">
      <section className="relative overflow-hidden px-4 pb-12 pt-10 md:px-8 md:pb-14 md:pt-14 lg:px-10">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          aria-hidden
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 70% 40%, rgba(61,122,85,0.22), transparent 55%), linear-gradient(115deg, rgba(20,36,26,0.06) 0%, transparent 45%)",
          }}
        />
        <div
          className="canopy-home-field pointer-events-none absolute inset-y-0 right-0 w-[min(58%,720px)] opacity-70"
          aria-hidden
        />

        <div className="relative mx-auto max-w-3xl">
          <div className="animate-rise mb-6 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-leaf" />
            Layer 1 site selection
          </div>

          <h1 className="animate-rise stagger-1 font-display text-[clamp(2.75rem,7vw,4.75rem)] font-semibold leading-[0.95] tracking-tight text-navy">
            Canopy
          </h1>

          <p className="animate-rise stagger-2 mt-5 max-w-xl text-lg leading-relaxed text-navy/80 md:text-xl">
            Three steps for{" "}
            <span className="font-semibold text-navy">
              {isPellet ? "pellets & briquettes" : "compressed biogas"}
            </span>
            : Scan for talukas, analyse a Location PIN, then open District data.
          </p>

          <div className="animate-rise stagger-3 mt-8 flex flex-wrap items-center gap-3">
            <Link to="/scan">
              <Button variant="primary" className="px-5 py-2.5 text-[15px]">
                Open Scan
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/location">
              <Button variant="secondary" className="px-5 py-2.5 text-[15px]">
                Open Location
              </Button>
            </Link>
          </div>

          <div className="animate-rise stagger-3 mt-8 flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              Business
            </span>
            <div className="inline-flex rounded-xl border border-line/80 bg-card/70 p-1 backdrop-blur-sm">
              <button
                type="button"
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-sm font-semibold transition",
                  mode === "cbg" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("cbg")}
              >
                CBG
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-sm font-semibold transition",
                  mode === "pellet" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("pellet")}
              >
                Pellets
              </button>
            </div>
            {!loading && data ? (
              <span className="text-xs text-muted">
                {data.meta.districtCount} districts · {data.meta.talukaCount ?? 0} talukas loaded
              </span>
            ) : (
              <span className="text-xs text-muted">Loading coverage…</span>
            )}
          </div>
        </div>
      </section>

      <section className="border-t border-line/60 bg-card/40 px-4 py-12 backdrop-blur-sm md:px-8 md:py-14 lg:px-10">
        <div className="mx-auto grid max-w-4xl gap-3 md:grid-cols-3">
          {tools.map((t, i) => (
            <Link
              key={t.to}
              to={t.to}
              className="group rounded-2xl border border-line/70 bg-card/80 p-5 transition hover:border-leaf/45 hover:bg-mist/40"
            >
              <div className="tabular text-[11px] font-semibold tracking-[0.14em] text-muted">
                0{i + 1}
              </div>
              <div className="mt-3 font-display text-xl font-semibold text-navy">{t.title}</div>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-leaf">
                Open
                <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
