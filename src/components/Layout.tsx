import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import {
  Command,
  Factory,
  Home,
  IndianRupee,
  LandPlot,
  Leaf,
  MapPinned,
  Sprout,
} from "lucide-react";
import { useData } from "../lib/DataContext";
import { locationHref, useSite } from "../lib/SiteContext";
import { moduleForPath, PLATFORM_MODULES } from "../lib/modules";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { cn } from "../lib/utils";

const MODULE_ICONS = {
  feedstock: Sprout,
  site: MapPinned,
  technology: Factory,
  finance: IndianRupee,
  earthworks: LandPlot,
  carbon: Leaf,
} as const;

function prefetchRoute(to: string) {
  if (to === "/scan") void import("../pages/ScannerPage");
  else if (to === "/location") void import("../pages/LocationPage");
  else if (to === "/district") void import("../pages/DistrictPage");
  else if (to === "/compare") void import("../pages/ComparePage");
  else if (to === "/technology") void import("../pages/PlantPage");
  else if (to === "/finance") void import("../pages/FinancePage");
  else if (to === "/inventory") void import("../pages/InventoryPage");
  else if (to === "/earthworks") void import("../pages/EarthworksPage");
  else if (to === "/carbon") void import("../pages/CarbonPage");
  else if (to === "/ga") void import("../pages/GaPage");
}

export function Layout() {
  const { meta, mode, setMode, compareIds, ensureDataset } = useData();
  const { site } = useSite();
  const { pathname } = useLocation();
  const active = moduleForPath(pathname);

  const warmTool = (to: string) => {
    if (to !== "/") ensureDataset();
    prefetchRoute(to);
  };

  return (
    <div className="canopy-grain relative min-h-screen text-ink">
      <div className="canopy-contours pointer-events-none fixed inset-0 opacity-80" aria-hidden />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1760px]">
        <aside className="no-print sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line/60 bg-card/70 px-3 py-5 backdrop-blur-md lg:flex xl:w-[268px]">
          <Link to="/" className="mb-6 flex items-center gap-3 px-2">
            <img
              src={`${import.meta.env.BASE_URL}cienergy-mark.png`}
              alt="Cienergy"
              className="h-9 w-auto"
            />
            <div className="min-w-0">
              <div className="font-display text-[15px] font-semibold leading-tight tracking-tight text-navy">
                Bioenergy Intelligence Platform
              </div>
              <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
                Cienergy
              </div>
            </div>
          </Link>

          <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-muted transition hover:bg-mist/70 hover:text-navy",
                  isActive && "bg-mist font-semibold text-navy"
                )
              }
            >
              <Home className="h-4 w-4 opacity-80" />
              Home
            </NavLink>

            {PLATFORM_MODULES.map((mod) => {
              const Icon = MODULE_ICONS[mod.id as keyof typeof MODULE_ICONS];
              const selected = active?.id === mod.id;
              return (
                <div key={mod.id} className="pt-1">
                  <NavLink
                    to={mod.to}
                    onMouseEnter={() => warmTool(mod.to)}
                    onFocus={() => warmTool(mod.to)}
                    className={() =>
                      cn(
                        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-mist/70 hover:text-navy",
                        selected && "bg-mist font-semibold text-navy"
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0 opacity-80" />
                    <span className="leading-snug">{mod.navLabel}</span>
                    {mod.pending ? (
                      <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide text-muted">
                        Soon
                      </span>
                    ) : null}
                  </NavLink>
                  {selected && mod.sections.length > 1 ? (
                    <div className="mt-1 ml-4 flex flex-col gap-0.5 border-l border-line/70 pl-3">
                      {mod.sections.map((section) => (
                        <NavLink
                          key={section.to}
                          to={section.to}
                          onMouseEnter={() => warmTool(section.to)}
                          className={({ isActive }) =>
                            cn(
                              "rounded-lg px-2 py-1.5 text-xs text-muted hover:text-navy",
                              isActive && "bg-white font-semibold text-navy"
                            )
                          }
                        >
                          {section.label}
                          {section.to === "/compare" && compareIds.length > 0 ? ` · ${compareIds.length}` : ""}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div className="mt-4 space-y-3 border-t border-line/70 pt-4">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
              Business
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line/80 bg-white/50 p-1">
              <button
                type="button"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-semibold",
                  mode === "cbg" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("cbg")}
              >
                CBG
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-lg px-2 py-2 text-xs font-semibold",
                  mode === "pellet" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("pellet")}
              >
                Pellets
              </button>
            </div>
            {meta ? (
              <div className="px-1 text-[11px] text-muted">
                {meta.districtCount} districts · {meta.talukaCount ?? 0} talukas
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-40 border-b border-line/60 bg-card/85 backdrop-blur-md">
            <div className="flex items-center gap-3 px-4 py-2.5">
              <Link to="/" className="flex min-w-0 items-center gap-2 lg:hidden">
                <img
                  src={`${import.meta.env.BASE_URL}cienergy-mark.png`}
                  alt="Cienergy"
                  className="h-8 w-auto"
                />
                <span className="truncate text-sm font-semibold text-navy">Bioenergy Intelligence Platform</span>
              </Link>

              <div className="hidden min-w-0 text-sm text-muted lg:block">
                {active ? (
                  <span className="font-semibold text-navy">{active.title}</span>
                ) : (
                  <span>Choose a module to screen a site, size the plant, and read the case.</span>
                )}
              </div>

              {site ? (
                <Link
                  to={locationHref(site)}
                  className="hidden max-w-[240px] truncate rounded-lg border border-line/80 bg-white/70 px-2 py-1 text-xs font-medium text-navy md:inline-block"
                  title={`${site.label}, ${site.district}, ${site.state} · ${site.radiusKm} km`}
                >
                  {site.label} · {site.radiusKm} km
                </Link>
              ) : null}

              <div className="ml-auto flex items-center gap-2">
                <div className="flex rounded-lg border border-line/80 bg-white/70 p-0.5 lg:hidden">
                  <button
                    type="button"
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-semibold",
                      mode === "cbg" ? "bg-navy text-white" : "text-muted"
                    )}
                    onClick={() => setMode("cbg")}
                  >
                    CBG
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-semibold",
                      mode === "pellet" ? "bg-navy text-white" : "text-muted"
                    )}
                    onClick={() => setMode("pellet")}
                  >
                    Pellets
                  </button>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-line/80 bg-white/70 px-2 py-1.5 text-xs text-muted hover:text-navy"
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

            <nav className="flex gap-1 overflow-x-auto border-t border-line/50 px-3 py-1.5 lg:hidden">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  cn(
                    "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs text-muted",
                    isActive && "bg-mist font-semibold text-navy"
                  )
                }
              >
                Home
              </NavLink>
              {PLATFORM_MODULES.map((mod) => (
                <NavLink
                  key={mod.id}
                  to={mod.to}
                  onMouseEnter={() => warmTool(mod.to)}
                  className={() =>
                    cn(
                      "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs text-muted",
                      active?.id === mod.id && "bg-mist font-semibold text-navy"
                    )
                  }
                >
                  {mod.navLabel}
                </NavLink>
              ))}
            </nav>

            {active && active.sections.length > 1 ? (
              <div className="flex gap-1 overflow-x-auto border-t border-line/40 px-3 py-1.5">
                {active.sections.map((section) => (
                  <NavLink
                    key={section.to}
                    to={section.to}
                    onMouseEnter={() => warmTool(section.to)}
                    className={({ isActive }) =>
                      cn(
                        "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs text-muted",
                        isActive && "bg-navy font-semibold text-white"
                      )
                    }
                  >
                    {section.label}
                  </NavLink>
                ))}
              </div>
            ) : null}
          </header>

          <main className="animate-fade min-w-0 flex-1 px-4 py-5 md:px-6 lg:px-8">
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
