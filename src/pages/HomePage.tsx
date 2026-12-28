import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck, Users } from "lucide-react";
import { useAuth, type DeskUser } from "../lib/AuthContext";
import { displayName, readJson } from "../lib/account";
import { useData } from "../lib/DataContext";
import { cn } from "../lib/utils";
import heroFields from "../assets/home/hero-fields.webp";
import locationFeedstock from "../assets/home/location-feedstock.webp";
import scanPlots from "../assets/home/scan-plots.webp";
import plantDigesters from "../assets/home/plant-digesters.webp";
import pelletMill from "../assets/home/pellet-mill.webp";
import financeCbg from "../assets/home/finance-cbg.webp";
import financePellets from "../assets/home/finance-pellets.webp";
import earthworksSite from "../assets/home/earthworks-site.webp";
import carbonCredits from "../assets/home/carbon-credits.webp";

type HomeMeta = {
  stateCount?: number | null;
  districtCount?: number | null;
  talukaCount?: number | null;
  plantCount?: number | null;
  pelletUnitCount?: number | null;
};

function count(value: number | null | undefined) {
  return value == null ? "—" : value.toLocaleString("en-IN");
}

const PRIMARY_CTA =
  "inline-flex items-center gap-2 rounded-full bg-[#f4faf6] px-4 py-2.5 text-sm font-semibold text-[#122018] transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]";
const GHOST_CTA =
  "inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#102018]/35 px-4 py-2.5 text-sm font-semibold text-[#f4faf6] backdrop-blur-sm transition hover:border-white/45 hover:bg-[#102018]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4faf6]";

function HomeHero({
  meta,
  pellet,
  kicker,
  actions,
}: {
  meta: HomeMeta | null | undefined;
  pellet: boolean;
  kicker?: ReactNode;
  actions: ReactNode;
}) {
  const figures = [
    ["States", count(meta?.stateCount)],
    ["Districts", count(meta?.districtCount)],
    ["Talukas", count(meta?.talukaCount)],
    pellet ? ["Pellet units", count(meta?.pelletUnitCount)] : ["CBG plants", count(meta?.plantCount)],
  ] as const;

  return (
    <section className="animate-rise relative isolate overflow-hidden rounded-[28px] bg-[#122018] text-[#f4faf6] shadow-[0_28px_64px_rgba(18,32,24,0.2)]">
      <img src={heroFields} alt="" className="absolute inset-0 h-full w-full object-cover object-[68%_center]" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#102018] via-[#102018]/78 to-[#102018]/25" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#102018]/75 to-transparent" aria-hidden />

      <div className="relative flex min-h-[22rem] flex-col justify-end px-5 pb-7 pt-16 md:min-h-[26rem] md:px-10 md:pb-9 md:pt-20">
        {kicker ? <div className="absolute right-4 top-4 md:right-6 md:top-6">{kicker}</div> : null}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d5e8dc]">
          <span>Cienergy</span>
          <span className="h-px w-5 bg-[#7cb892]/80" />
          <span>{pellet ? "Pellets and briquettes" : "CBG"}</span>
        </div>
        <h1 className="mt-4 max-w-xl font-display text-[2.35rem] font-semibold leading-[0.98] tracking-tight md:text-[3.15rem]">
          Bioenergy Intelligence Platform
        </h1>
        <div className="mt-7 flex flex-wrap gap-2.5">{actions}</div>
      </div>

      <dl className="relative grid grid-cols-2 border-t border-white/10 bg-[#102018]/62 backdrop-blur-md md:grid-cols-4">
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
            <dd className="mt-2 font-display text-[1.75rem] font-semibold leading-none tabular-nums text-white md:text-[1.9rem]">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ModuleGrid({ pellet, onWarm }: { pellet: boolean; onWarm: () => void }) {
  const modules = [
    { to: "/suitability/feedstock", title: "Location Suitability", image: locationFeedstock },
    { to: "/scan", title: "Site Selection Optimizer", image: scanPlots },
    { to: "/technology", title: "Plant Technology", image: pellet ? pelletMill : plantDigesters },
    { to: "/finance", title: "Financial Modelling", image: pellet ? financePellets : financeCbg },
    { to: "/earthworks", title: "Earthworks", image: earthworksSite },
    { to: "/carbon", title: "Carbon credits", image: carbonCredits },
  ];

  return (
    <section className="animate-rise stagger-1 grid gap-3 sm:grid-cols-2">
      {modules.map((mod) => (
        <Link
          key={mod.to}
          to={mod.to}
          onMouseEnter={onWarm}
          onFocus={onWarm}
          className="group relative isolate block aspect-[16/10] overflow-hidden rounded-[24px] shadow-[0_16px_36px_rgba(18,32,24,0.12)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
        >
          <img
            src={mod.image}
            alt=""
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
          />
          <span className="absolute inset-0 bg-gradient-to-t from-[#102018]/90 via-[#102018]/25 to-transparent" aria-hidden />
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-5 py-4">
            <span className="font-display text-[1.3rem] font-semibold tracking-tight text-white md:text-[1.5rem]">
              {mod.title}
            </span>
            <ArrowRight className="mb-1 h-5 w-5 shrink-0 text-white transition group-hover:translate-x-0.5" />
          </span>
        </Link>
      ))}
    </section>
  );
}

function TeamStrip() {
  const [users, setUsers] = useState<DeskUser[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users", { credentials: "same-origin" })
      .then(async (res) => (res.ok ? ((await readJson(res)).users as DeskUser[]) : null))
      .then((list) => {
        if (!cancelled) setUsers(list ?? []);
      })
      .catch(() => {
        if (!cancelled) setUsers([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = users?.filter((u) => u.status === "active") ?? [];
  const admins = active.filter((u) => u.role === "admin").length;
  const awaiting = active.filter((u) => u.mustChangePassword).length;

  return (
    <section className="animate-rise flex flex-col gap-3 rounded-[24px] border border-line/80 bg-card/90 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-mist text-navy">
          <Users className="h-5 w-5" />
        </span>
        <div>
          <div className="text-sm font-semibold text-navy">Team & access</div>
          <div className="text-xs text-muted">
            {users == null
              ? "Loading members…"
              : `${active.length} active ${active.length === 1 ? "member" : "members"} · ${admins} ${admins === 1 ? "admin" : "admins"}${awaiting ? ` · ${awaiting} awaiting first sign-in` : ""}`}
          </div>
        </div>
      </div>
      <Link
        to="/users"
        className="inline-flex items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-2"
      >
        Manage users
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}

export function HomePage() {
  const { meta, mode, ensureDataset } = useData();
  const { user } = useAuth();
  const pellet = mode === "pellet";
  const warm = () => ensureDataset();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-3">
      <HomeHero
        meta={meta}
        pellet={pellet}
        kicker={
          user ? (
            <span className="inline-flex max-w-[16rem] items-center gap-1.5 truncate rounded-full border border-white/20 bg-[#102018]/45 px-3 py-1.5 text-xs font-medium text-[#e6f2ea] backdrop-blur-sm">
              {user.role === "admin" ? <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> : null}
              <span className="truncate">Welcome, {displayName(user)}</span>
            </span>
          ) : null
        }
        actions={
          <>
            <Link to="/suitability/feedstock" onMouseEnter={warm} onFocus={warm} className={PRIMARY_CTA}>
              Read a location
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/scan" onMouseEnter={warm} onFocus={warm} className={GHOST_CTA}>
              Find talukas
            </Link>
          </>
        }
      />
      {user?.role === "admin" ? <TeamStrip /> : null}
      <ModuleGrid pellet={pellet} onWarm={warm} />
    </div>
  );
}
