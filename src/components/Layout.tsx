import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import {
  Command,
  Leaf,
  MapPinned,
  Building2,
  CircleDot,
  Scale,
  SlidersHorizontal,
  Home,
  Factory,
  IndianRupee,
} from "lucide-react";
import { useData } from "../lib/DataContext";
import { locationHref, useSite } from "../lib/SiteContext";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { FreshnessBadge } from "./ui";
import { cn } from "../lib/utils";

const links = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/scan", label: "Scan", icon: MapPinned },
  { to: "/location", label: "Location", icon: CircleDot },
  { to: "/district", label: "District", icon: Building2 },
  { to: "/compare", label: "Compare", icon: Scale },
  { to: "/technology", label: "Technology Selection", icon: Factory },
  { to: "/finance", label: "Finance", icon: IndianRupee },
  { to: "/inventory", label: "Inventory & Setting", icon: SlidersHorizontal },
];

function prefetchRoute(to: string) {
  if (to === "/scan") void import("../pages/ScannerPage");
  else if (to === "/location") void import("../pages/LocationPage");
  else if (to === "/district") void import("../pages/DistrictPage");
  else if (to === "/compare") void import("../pages/ComparePage");
  else if (to === "/technology") void import("../pages/PlantPage");
  else if (to === "/finance") void import("../pages/FinancePage");
  else if (to === "/inventory") void import("../pages/InventoryPage");
}

export function Layout() {
  const { meta, generatedAt, mode, setMode, compareIds, ensureDataset } = useData();
  const { site } = useSite();
  const { pathname } = useLocation();
  const isHome = pathname === "/" || pathname === "";

  const warmTool = (to: string) => {
    if (to !== "/") ensureDataset();
    prefetchRoute(to);
  };

  return (
    <div className="canopy-grain relative min-h-screen text-ink">
      <div className="canopy-contours pointer-events-none fixed inset-0 opacity-80" aria-hidden />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1760px]">
        <aside className="no-print sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-line/60 bg-card/55 px-4 py-5 backdrop-blur-md lg:flex xl:w-[248px]">
          <Link to="/" className="group mb-8 block px-1">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-navy text-leaf-soft transition group-hover:scale-[1.03]">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-xl font-semibold leading-none tracking-tight text-navy">
                  Canopy
                </div>
                <div className="mt-1 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
                  Desk
                </div>
              </div>
            </div>
          </Link>

          <nav className="flex flex-1 flex-col gap-1">
            {links.map((l) => {
              const Icon = l.icon;
              return (
                <NavLink
                  key={l.to}
                  to={l.to}
                  end={l.end}
                  onMouseEnter={() => warmTool(l.to)}
                  onFocus={() => warmTool(l.to)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-muted transition duration-200 hover:bg-mist/70 hover:text-navy",
                      isActive && "bg-mist font-semibold text-navy"
                    )
                  }
                >
                  <Icon className="h-4 w-4 opacity-80" />
                  <span>{l.label}</span>
                  {l.to === "/compare" && compareIds.length > 0 ? (
                    <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-leaf px-1.5 text-[10px] font-semibold text-white">
                      {compareIds.length}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3 border-t border-line/70 pt-4">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Business
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line/80 bg-white/50 p-1">
              <button
                type="button"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-semibold transition",
                  mode === "cbg" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("cbg")}
              >
                CBG
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-semibold transition",
                  mode === "pellet" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("pellet")}
              >
                Pellets
              </button>
            </div>
            <div className="px-1 text-[11px] leading-snug text-muted">
              {mode === "pellet"
                ? "Competition = pellet units · industrial residue offtake"
                : "Competition = CBG plants · gas demand + pipeline"}
            </div>
            {meta ? (
              <div className="px-1 text-[11px] text-muted">
                {meta.districtCount} districts · {meta.talukaCount ?? 0} talukas
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-40 border-b border-line/60 bg-card/70 backdrop-blur-md">
            <div className="flex items-center gap-3 px-4 py-3">
              <Link to="/" className="flex items-center gap-2 lg:hidden">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-navy text-leaf-soft">
                  <Leaf className="h-4 w-4" />
                </div>
                <span className="font-display text-lg font-semibold text-navy">Canopy</span>
              </Link>

              <div className="hidden min-w-0 text-sm text-muted lg:block">
                {isHome ? (
                  <span>Scan · Location · District</span>
                ) : (
                  <>
                    Layer 1 site selection ·{" "}
                    <span className="font-semibold text-navy">
                      {mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
                    </span>
                  </>
                )}
              </div>

              {site ? (
                <Link
                  to={locationHref(site)}
                  className="hidden max-w-[280px] truncate rounded-xl border border-line/80 bg-white/60 px-2.5 py-1 text-xs font-medium text-navy lg:inline-block"
                  title={`${site.label}, ${site.district}, ${site.state} · ${site.radiusKm} km`}
                >
                  {site.label} · {site.radiusKm} km
                </Link>
              ) : (
                <Link to="/location" className="hidden text-xs text-muted lg:inline">
                  No location selected
                </Link>
              )}

              <div className="ml-auto flex items-center gap-2">
                <div className="flex rounded-xl border border-line/80 bg-white/50 p-0.5 lg:hidden">
                  <button
                    type="button"
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold",
                      mode === "cbg" ? "bg-navy text-white" : "text-muted"
                    )}
                    onClick={() => setMode("cbg")}
                  >
                    CBG
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-semibold",
                      mode === "pellet" ? "bg-navy text-white" : "text-muted"
                    )}
                    onClick={() => setMode("pellet")}
                  >
                    Pellets
                  </button>
                </div>
                <FreshnessBadge generatedAt={generatedAt} />
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-xl border border-line/80 bg-white/50 px-2.5 py-1.5 text-xs text-muted transition hover:border-leaf/40 hover:text-navy"
                  onClick={() =>
                    window.dispatchEvent(
                      new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true })
                    )
                  }
                >
                  <Command className="h-3.5 w-3.5" />
                  K
                </button>
              </div>
            </div>

            <div className="border-t border-line/50 px-3 py-1.5 lg:hidden">
              <div className="flex gap-1 overflow-x-auto">
                {links.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.end}
                    className={({ isActive }) =>
                      cn(
                        "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs text-muted",
                        isActive && "bg-mist font-semibold text-navy"
                      )
                    }
                  >
                    {l.label}
                    {l.to === "/compare" && compareIds.length > 0 ? ` · ${compareIds.length}` : ""}
                  </NavLink>
                ))}
              </div>
            </div>
          </header>

          <main
            className={cn(
              "animate-fade min-w-0 flex-1",
              isHome
                ? "px-0 py-0"
                : "px-4 py-5 md:px-6 md:py-6 lg:px-8 lg:py-7 xl:px-10 xl:py-8"
            )}
          >
            <ErrorBoundary label="This page hit a problem" resetKey={pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>

      <CommandPalette />
    </div>
  );
}
