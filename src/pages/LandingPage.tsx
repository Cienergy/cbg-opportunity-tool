import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  Factory,
  FileText,
  IndianRupee,
  Landmark,
  Leaf,
  LockKeyhole,
  LogIn,
  MapPin,
  MapPinned,
  Radar,
  Satellite,
  Sprout,
  Trees,
} from "lucide-react";
import { readJson } from "../lib/account";
import { cn } from "../lib/utils";
import heroFields from "../assets/home/hero-fields.webp";
import pelletMill from "../assets/home/pellet-mill.webp";
import plantDigesters from "../assets/home/plant-digesters.webp";
import earthworksSite from "../assets/home/earthworks-site.webp";
import productLocation from "../assets/home/product-location.webp";
import productScan from "../assets/home/product-scan.webp";
import productTechnology from "../assets/home/product-technology.webp";
import productFinance from "../assets/home/product-finance.webp";
import productCarbon from "../assets/home/product-carbon.webp";

type Summary = Partial<
  Record<
    | "stateCount"
    | "districtCount"
    | "talukaCount"
    | "plantCount"
    | "pelletUnitCount"
    | "gaCount"
    | "sugarMillCount"
    | "sawmillCount",
    number | null
  >
>;

const YEAR = new Date().getFullYear();

function count(value: number | null | undefined) {
  return value == null ? "—" : value.toLocaleString("en-IN");
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const NAV = [
  ["how", "How it works"],
  ["modules", "Modules"],
  ["who", "Who it's for"],
  ["data", "Data"],
] as const;

function SectionHeading({ kicker, title, children }: { kicker: string; title: string; children?: ReactNode }) {
  return (
    <div className="max-w-2xl">
      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-leaf">{kicker}</div>
      <h2 className="mt-3 font-display text-[2rem] font-semibold leading-[1.05] tracking-tight text-navy md:text-[2.6rem]">
        {title}
      </h2>
      {children ? <p className="mt-3 text-[15px] leading-relaxed text-muted md:text-base">{children}</p> : null}
    </div>
  );
}

function ProductFrame({ src, alt, label, className }: { src: string; alt: string; label: string; className?: string }) {
  return (
    <figure
      className={cn(
        "overflow-hidden rounded-[18px] border border-line/80 bg-card shadow-[0_30px_70px_rgba(18,32,24,0.22)]",
        className
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-line/70 bg-[#eef5f0] px-3.5 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-[#d6a19a]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#dcc48f]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#9cc4a9]" />
        <span className="ml-3 truncate text-[11px] font-medium text-muted">{label}</span>
      </div>
      <img src={src} alt={alt} loading="lazy" width={1172} height={841} className="block h-auto w-full" />
    </figure>
  );
}

const STEPS = [
  {
    icon: MapPin,
    title: "Drop a pin",
    body: "Search a village, taluka or coordinates, or click the map. Set the catchment radius the plant will draw from.",
  },
  {
    icon: Radar,
    title: "Read the catchment",
    body: "Surplus crop residue, gas demand, pipelines, competing plants and live crop health inside that radius.",
  },
  {
    icon: Factory,
    title: "Size the plant",
    body: "The feed mix sets output, digesters or mills, machines, land, connected load and capex.",
  },
  {
    icon: FileText,
    title: "Model and report",
    body: "Capex, EBITDA and payback with subsidies, carbon credits, and a detailed project report in Word.",
  },
];

const MODULES = [
  {
    id: "location",
    icon: Sprout,
    kicker: "Location Suitability",
    title: "Everything inside the catchment, on one map",
    image: productLocation,
    points: [
      "Surplus biomass by crop and by taluka, within any radius",
      "Gas demand, city gas areas and distance to the pipeline grid",
      "Competing CBG plants, sugar mills, sawmills and pellet units",
      "Live NDVI, soil moisture and weather, with ISRO Bhuvan land use",
    ],
  },
  {
    id: "scan",
    icon: MapPinned,
    kicker: "Site Selection Optimizer",
    title: "Rank every taluka in a district",
    image: productScan,
    points: [
      "Screen on biomass, pipeline reach, demand and competition",
      "A fit score and pass-or-miss checks for each taluka",
      "Pin up to three sites and compare them side by side",
    ],
  },
  {
    id: "technology",
    icon: Factory,
    kicker: "Plant Technology",
    title: "Design the plant from the feed mix",
    image: productTechnology,
    points: [
      "Set how much of each residue the plant takes, against what's available",
      "Output, digesters, connected load and land for that mix",
      "Capex by package, with every machine and setting editable",
    ],
  },
  {
    id: "finance",
    icon: IndianRupee,
    kicker: "Financial Modelling",
    title: "Know the returns before the site visit",
    image: productFinance,
    points: [
      "Project capex, annual EBITDA and simple payback",
      "Central (MoPNG) and state subsidies switched on or off",
      "Revenue and cost lines, and a DPR export for the selected site",
    ],
  },
  {
    id: "carbon",
    icon: Leaf,
    kicker: "Carbon credits",
    title: "Put a number on the credits",
    image: productCarbon,
    points: [
      "Baseline avoided: open burning, landfill methane, fossil fuel displaced",
      "Project emissions and leakage taken off",
      "Net credits per year, per tonne of output, and credit revenue",
    ],
  },
];

const AUDIENCES = [
  {
    icon: Factory,
    title: "CBG developers",
    body: "Shortlist sites with feedstock and offtake, size the digesters, and take a DPR into the first meeting.",
    image: plantDigesters,
  },
  {
    icon: Trees,
    title: "Pellet and briquette producers",
    body: "Switch the whole desk to pellets: residue, sawmills, existing units, mills, presses and returns.",
    image: pelletMill,
  },
  {
    icon: Landmark,
    title: "Investors and lenders",
    body: "Compare proposals on the same data and assumptions, from catchment to payback and carbon.",
    image: earthworksSite,
  },
];

const SOURCES = [
  { icon: Sprout, title: "Crop residue", body: "Generation and surplus by crop, district and taluka" },
  { icon: Building2, title: "Plants and mills", body: "CBG plants (operating and closed), sugar mills, sawmills, pellet units" },
  { icon: MapPinned, title: "Gas network", body: "City gas areas, demand and the pipeline grid" },
  { icon: Satellite, title: "Live earth observation", body: "Agromonitoring NDVI, soil and weather; ISRO Bhuvan land use" },
];

export function LandingPage() {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/data?file=summary")
      .then(async (res) => (res.ok ? ((await readJson(res)).meta as Summary) : null))
      .then((value) => {
        if (!cancelled && value) setSummary(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const figures = [
    ["States", summary?.stateCount],
    ["Districts", summary?.districtCount],
    ["Talukas", summary?.talukaCount],
    ["CBG plants", summary?.plantCount],
    ["Pellet units", summary?.pelletUnitCount],
    ["City gas areas", summary?.gaCount],
  ] as const;

  return (
    <div className="canopy-grain relative min-h-screen bg-[#f4faf6] text-ink">
      <header className="sticky top-0 z-40 border-b border-line/60 bg-[#f4faf6]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}cienergy-mark.png`} alt="Cienergy" className="h-8 w-auto sm:h-9" />
            <div className="min-w-0">
              <div className="truncate font-display text-[13px] font-semibold leading-tight tracking-tight text-navy sm:text-[15px]">
                Bioenergy Intelligence Platform
              </div>
              <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">Cienergy</div>
            </div>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
            {NAV.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToId(id)}
                className="rounded-full px-3 py-1.5 text-sm font-medium text-navy/75 transition hover:bg-mist/70 hover:text-navy"
              >
                {label}
              </button>
            ))}
          </nav>
          <Link
            to="/login"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:bg-navy-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
          >
            <LogIn className="h-4 w-4" />
            Sign in
          </Link>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-[#122018] text-[#f4faf6]">
        <img src={heroFields} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_center] opacity-70" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102018] via-[#102018]/85 to-[#102018]/40" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#102018] to-transparent" aria-hidden />

        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-14 md:px-6 md:pb-20 md:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-12">
          <div className="animate-rise">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#b7d4c2]">
              <span>CBG</span>
              <span className="h-px w-4 bg-[#7cb892]/80" />
              <span>Pellets and briquettes</span>
            </div>
            <h1 className="mt-5 font-display text-[2.5rem] font-semibold leading-[1.02] tracking-tight sm:text-[3rem] lg:text-[3.6rem]">
              Find, size and finance bioenergy plants across India.
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-[#d5e8dc] md:text-[17px]">
              One desk from a pin on the map to a project report. Read the feedstock around any site, rank talukas,
              design the plant, and see capex, payback and carbon credits.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-full bg-[#f4faf6] px-5 py-3 text-sm font-semibold text-[#122018] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]"
              >
                Sign in to the desk
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => scrollToId("how")}
                className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#102018]/35 px-5 py-3 text-sm font-semibold text-[#f4faf6] backdrop-blur-sm transition hover:border-white/45 hover:bg-[#102018]/55"
              >
                See how it works
              </button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#cfe3d6]">
              {["Taluka-level biomass", "Live crop health", "Subsidy-aware returns", "DPR in Word"].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#7cb892]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="animate-rise stagger-1 relative">
            <ProductFrame
              src={productLocation}
              alt="Location Suitability: a 50 km catchment around Dhari, Gujarat, with surplus biomass, talukas and nearby CBG plants"
              label="Location Suitability · Dhari, Amreli · 50 km"
            />
            <div className="absolute -bottom-5 left-4 hidden rounded-2xl border border-white/15 bg-[#102018]/80 px-4 py-3 shadow-[0_16px_36px_rgba(0,0,0,0.3)] backdrop-blur-md sm:block">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#b7d4c2]">Surplus in 50 km</div>
              <div className="mt-1 font-display text-xl font-semibold text-white">845 KTPA</div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Coverage" className="border-b border-line/70 bg-card">
        <dl className="mx-auto grid w-full max-w-6xl grid-cols-2 px-4 sm:grid-cols-3 md:px-6 lg:grid-cols-6">
          {figures.map(([label, value], index) => (
            <div
              key={label}
              className={cn(
                "px-2 py-6 sm:px-4",
                index % 2 === 1 && "border-l border-line/60 sm:border-l-0",
                index % 3 !== 0 && "sm:border-l sm:border-line/60",
                index > 0 && "lg:border-l lg:border-line/60"
              )}
            >
              <dd className="font-display text-[1.9rem] font-semibold leading-none tabular-nums text-navy">{count(value)}</dd>
              <dt className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
            </div>
          ))}
        </dl>
      </section>

      <main className="relative">
        <div className="canopy-contours pointer-events-none absolute inset-0 opacity-70" aria-hidden />

        <section id="how" className="relative mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 md:px-6 md:py-24">
          <SectionHeading kicker="How it works" title="From a pin on the map to a project report">
            The same location carries through every module, so feedstock, design, finance and carbon always describe one plant.
          </SectionHeading>
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative rounded-[22px] border border-line/80 bg-card/90 p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-navy text-white">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-3xl font-semibold text-mist">{index + 1}</span>
                </div>
                <h3 className="mt-5 text-base font-semibold text-navy">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="modules" className="relative scroll-mt-16 border-y border-line/70 bg-card/70 py-20 md:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 md:px-6">
            <SectionHeading kicker="Modules" title="Five tools, one site">
              Each module opens on the site you pinned. Switch between CBG and pellets at any time.
            </SectionHeading>

            <div className="mt-14 space-y-20 md:space-y-24">
              {MODULES.map((mod, index) => (
                <article
                  key={mod.id}
                  className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14"
                >
                  <div className={cn(index % 2 === 1 && "lg:order-2")}>
                    <div className="inline-flex items-center gap-2 rounded-full bg-mist px-3 py-1 text-xs font-semibold text-navy">
                      <mod.icon className="h-3.5 w-3.5" />
                      {mod.kicker}
                    </div>
                    <h3 className="mt-4 font-display text-[1.7rem] font-semibold leading-[1.1] tracking-tight text-navy md:text-[2.1rem]">
                      {mod.title}
                    </h3>
                    <ul className="mt-5 space-y-3">
                      {mod.points.map((point) => (
                        <li key={point} className="flex gap-3 text-[15px] leading-relaxed text-ink/85">
                          <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-invest-bg text-invest">
                            <Check className="h-3 w-3" />
                          </span>
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <ProductFrame
                    src={mod.image}
                    alt={`${mod.kicker} screen`}
                    label={mod.kicker}
                    className={cn(index % 2 === 1 && "lg:order-1")}
                  />
                </article>
              ))}
            </div>

            <div className="mt-20 flex flex-col gap-4 rounded-[22px] border border-dashed border-line bg-[#f4faf6] p-5 sm:flex-row sm:items-center">
              <img src={earthworksSite} alt="" className="h-20 w-full rounded-2xl object-cover sm:w-32" />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-navy">Earthworks estimation</h3>
                  <span className="rounded-full bg-watch-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-watch">
                    Coming soon
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">
                  Clearing, levelling, tank excavation, roads and surplus soil for the sized plot.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="who" className="relative mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 md:px-6 md:py-24">
          <SectionHeading kicker="Who it's for" title="Built for the people who back and build plants" />
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map((item) => (
              <article key={item.title} className="overflow-hidden rounded-[22px] border border-line/80 bg-card/90">
                <img src={item.image} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <item.icon className="h-4 w-4 text-leaf" />
                    <h3 className="text-base font-semibold text-navy">{item.title}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="data" className="relative scroll-mt-16 bg-[#122018] py-20 text-[#f4faf6] md:py-24">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 md:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7cb892]">Data</div>
              <h2 className="mt-3 font-display text-[2rem] font-semibold leading-[1.05] tracking-tight md:text-[2.6rem]">
                What's underneath every number
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#cfe3d6] md:text-base">
                Cienergy's district and taluka analysis, joined with plant registers, the gas network, and live satellite
                readings for the point you pick.
              </p>
              <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5">
                {(
                  [
                    ["Talukas with residue data", summary?.talukaCount],
                    ["CBG plants tracked", summary?.plantCount],
                    ["Sugar mills", summary?.sugarMillCount],
                    ["Sawmills", summary?.sawmillCount],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="border-l border-white/15 pl-4">
                    <dd className="font-display text-2xl font-semibold tabular-nums text-white">{count(value)}</dd>
                    <dt className="mt-1 text-xs text-[#b7d4c2]">{label}</dt>
                  </div>
                ))}
              </dl>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {SOURCES.map((source) => (
                <li key={source.title} className="rounded-[20px] border border-white/10 bg-white/[0.04] p-5">
                  <source.icon className="h-5 w-5 text-[#7cb892]" />
                  <h3 className="mt-4 text-[15px] font-semibold text-white">{source.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#cfe3d6]">{source.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="relative mx-auto w-full max-w-6xl px-4 py-20 md:px-6 md:py-24">
          <div className="relative isolate overflow-hidden rounded-[28px] bg-navy px-6 py-12 text-center text-white md:px-12 md:py-16">
            <img src={heroFields} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />
            <h2 className="mx-auto max-w-2xl font-display text-[2rem] font-semibold leading-[1.05] tracking-tight md:text-[2.6rem]">
              Your next site is already on the map.
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-[15px] text-[#d5e8dc]">
              Sign in with the account your Cienergy administrator set up for you.
            </p>
            <Link
              to="/login"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#f4faf6] px-6 py-3 text-sm font-semibold text-[#122018] transition hover:bg-white"
            >
              Sign in to the desk
              <ArrowRight className="h-4 w-4" />
            </Link>
            <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[#b7d4c2]">
              <LockKeyhole className="h-3.5 w-3.5" />
              Need access? Ask your Cienergy administrator.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70 bg-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center md:px-6">
          <img src={`${import.meta.env.BASE_URL}cienergy-logo.png`} alt="Cienergy" className="h-8 w-auto" />
          <span>© {YEAR} Cienergy · Bioenergy Intelligence Platform</span>
        </div>
      </footer>
    </div>
  );
}
