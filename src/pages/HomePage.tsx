import { Link } from "react-router-dom";
import { ArrowRight, CircleDot, MapPinned, Scale } from "lucide-react";
import { Button } from "../components/ui";
import { useData } from "../lib/DataContext";
import { cn } from "../lib/utils";

const paths = [
  {
    to: "/scan",
    icon: MapPinned,
    step: "01",
    title: "Find a taluka",
    body: "Rank catchments by biomass, pipeline, and competition for your business mode.",
  },
  {
    to: "/catchment",
    icon: CircleDot,
    step: "02",
    title: "Read the catchment",
    body: "Drop a pin, set the radius, and layer surplus, mills, and satellite context.",
  },
  {
    to: "/compare",
    icon: Scale,
    step: "03",
    title: "Compare shortlist",
    body: "Hold up to three districts side by side before you brief the next diligence step.",
  },
] as const;

export function HomePage() {
  const { data, mode, setMode, loading } = useData();
  const isPellet = mode === "pellet";

  return (
    <div className="relative min-w-0 overflow-x-hidden">
      {/* Hero — one composition: brand, headline, line, CTAs */}
      <section className="relative overflow-hidden px-4 pb-16 pt-10 md:px-8 md:pb-20 md:pt-14 lg:px-10">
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
            Find the right taluka centre for{" "}
            <span className="font-semibold text-navy">
              {isPellet ? "pellets & briquettes" : "compressed biogas"}
            </span>
            — before you dig into diligence.
          </p>

          <p className="animate-rise stagger-2 mt-3 max-w-lg text-sm leading-relaxed text-muted md:text-[15px]">
            C–A–P–S screening on biomass, access, pipeline, and competition. Maps stay in the room
            with you — not buried in a sheet.
          </p>

          <div className="animate-rise stagger-3 mt-8 flex flex-wrap items-center gap-3">
            <Link to="/scan">
              <Button variant="primary" className="px-5 py-2.5 text-[15px]">
                Start finding sites
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link to="/catchment">
              <Button variant="secondary" className="px-5 py-2.5 text-[15px]">
                Open catchment map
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

      {/* One section: the path through the desk */}
      <section className="border-t border-line/60 bg-card/40 px-4 py-12 backdrop-blur-sm md:px-8 md:py-14 lg:px-10">
        <div className="mx-auto max-w-4xl">
          <div className="mb-8 max-w-xl">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-leaf">
              How to work
            </div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-navy md:text-3xl">
              Three moves on the desk
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted md:text-[15px]">
              Stay in one mode. Find candidates, read the catchment, then compare a shortlist.
            </p>
          </div>

          <ol className="grid gap-3 md:grid-cols-3">
            {paths.map((p) => {
              const Icon = p.icon;
              return (
                <li key={p.to}>
                  <Link
                    to={p.to}
                    className="group flex h-full flex-col rounded-2xl border border-line/70 bg-card/80 p-5 transition duration-200 hover:border-leaf/45 hover:bg-mist/40"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="tabular text-[11px] font-semibold tracking-[0.14em] text-muted">
                        {p.step}
                      </span>
                      <Icon className="h-4 w-4 text-leaf opacity-80 transition group-hover:translate-x-0.5" />
                    </div>
                    <div className="font-display text-xl font-semibold text-navy">{p.title}</div>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{p.body}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-leaf">
                      Open
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    </div>
  );
}
