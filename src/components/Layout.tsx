import { NavLink, Outlet, Link, useLocation } from "react-router-dom";
import { Command } from "lucide-react";
import { useData } from "../lib/DataContext";
import { locationHref, useSite } from "../lib/SiteContext";
import { moduleForPath, PLATFORM_MODULES } from "../lib/modules";
import { CommandPalette } from "./CommandPalette";
import { ErrorBoundary } from "./ErrorBoundary";
import { cn } from "../lib/utils";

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
  const { mode, setMode, ensureDataset } = useData();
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

      <div className="relative flex min-h-screen w-full flex-col">
        <header className="no-print sticky top-0 z-40 border-b border-line/60 bg-card/90 backdrop-blur-md">
          <div className="flex items-center gap-3 px-4 py-2.5">
            <Link to="/" className="flex min-w-0 items-center gap-2">
              <img
                src={`${import.meta.env.BASE_URL}cienergy-mark.png`}
                alt="Cienergy"
                className="h-8 w-auto"
              />
              <span className="truncate text-sm font-semibold text-navy">Bioenergy Intelligence Platform</span>
            </Link>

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
              <div className="flex rounded-lg border border-line/80 bg-white/70 p-0.5">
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

          <nav className="flex gap-1 overflow-x-auto border-t border-line/50 px-3 py-1.5">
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
            {PLATFORM_MODULES.map((mod) => {
              const selected = active?.id === mod.id;
              return (
                <NavLink
                  key={mod.id}
                  to={mod.to}
                  onMouseEnter={() => warmTool(mod.to)}
                  onFocus={() => warmTool(mod.to)}
                  className={() =>
                    cn(
                      "whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs text-muted",
                      selected && "bg-mist font-semibold text-navy"
                    )
                  }
                >
                  {mod.id === "carbon" ? "Carbon" : mod.title}
                </NavLink>
              );
            })}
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

      <CommandPalette />
    </div>
  );
}
