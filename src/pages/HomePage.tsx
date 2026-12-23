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
  const { meta, mode, setMode, ensureDataset } = useData();
  const isPellet = mode === "pellet";

  const warmTool = (to: string) => {
    ensureDataset();
    if (to === "/scan") void import("./ScannerPage");
    else if (to === "/location") void import("./LocationPage");
    else if (to === "/district") void import("./DistrictPage");
  };

  return (
    <div className="relative flex min-h-[calc(100dvh-3.75rem)] min-w-0 flex-col overflow-x-hidden lg:min-h-[calc(100dvh-0px)]">
      <section className="relative flex flex-1 flex-col justify-center overflow-hidden px-4 py-10 md:px-8 md:py-12 lg:px-10">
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

        <div className="relative mx-auto w-full max-w-7xl">
          <div className="max-w-3xl">
            <img
              src={`${import.meta.env.BASE_URL}cienergy-logo.png`}
              alt="Cienergy"
              className="animate-rise mb-6 h-auto w-[min(100%,280px)]"
            />

            <div className="animate-rise mb-5 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-leaf" />
              Layer 1 site selection
            </div>

            <h1 className="animate-rise stagger-1 font-display text-[clamp(2.75rem,6vw,5rem)] font-semibold leading-[0.95] tracking-tight text-navy">
              Canopy
            </h1>

            <p className="animate-rise stagger-2 mt-5 max-w-2xl text-lg leading-relaxed text-navy/80 md:text-xl lg:text-[1.35rem]">
              Three steps for{" "}
              <span className="font-semibold text-navy">
                {isPellet ? "pellets & briquettes" : "compressed biogas"}
              </span>
              : Scan for talukas, analyse a Location PIN, then open District data. Technology Selection and Finance follow that location, using Inventory & Setting for the line and the feedstock bill.
            </p>

            <div className="animate-rise stagger-3 mt-7 flex flex-wrap items-center gap-3">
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

            <div className="animate-rise stagger-3 mt-6 flex flex-wrap items-center gap-3">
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
              {meta ? (
                <span className="text-xs text-muted">
                  {meta.districtCount} districts · {meta.talukaCount ?? 0} talukas loaded
                </span>
              ) : (
                <span className="text-xs text-muted">Loading coverage…</span>
              )}
            </div>
          </div>

          <div className="animate-rise stagger-3 mt-10 grid w-full gap-3 sm:grid-cols-3 lg:gap-4">
            {tools.map((t, i) => (
              <Link
                key={t.to}
                to={t.to}
                onMouseEnter={() => warmTool(t.to)}
                onFocus={() => warmTool(t.to)}
                className="group flex min-h-[11.5rem] flex-col rounded-2xl border border-line/70 bg-card/85 p-5 shadow-[0_1px_0_rgba(20,36,26,0.04)] backdrop-blur-sm transition hover:border-leaf/45 hover:bg-mist/50 lg:min-h-[13rem] lg:p-6"
              >
                <div className="tabular text-[11px] font-semibold tracking-[0.14em] text-muted">
                  0{i + 1}
                </div>
                <div className="mt-3 font-display text-xl font-semibold text-navy">{t.title}</div>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t.body}</p>
                <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-semibold text-leaf">
                  Open
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
