import { useEffect, useRef } from "react";
import { NavLink, Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import {
  Command,
  Factory,
  Home,
  IndianRupee,
  LandPlot,
  Leaf,
  LogOut,
  MapPinned,
  Sprout,
  X,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { useData } from "../lib/DataContext";
import { locationHref, siteId, useSite } from "../lib/SiteContext";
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
  else if (to.startsWith("/suitability")) void import("../pages/LocationPage");
  else if (to === "/compare") void import("../pages/ComparePinsPage");
  else if (to === "/technology") void import("../pages/PlantPage");
  else if (to === "/finance") void import("../pages/FinancePage");
  else if (to === "/inventory") void import("../pages/InventoryPage");
  else if (to === "/earthworks") void import("../pages/EarthworksPage");
  else if (to === "/carbon") void import("../pages/CarbonPage");
  else if (to === "/ga") void import("../pages/GaPage");
}

function sectionHref(to: string, search: string) {
  if (!to.startsWith("/suitability")) return to;
  return search ? `${to}${search}` : to;
}

export function Layout() {
  const { meta, mode, setMode, ensureDataset } = useData();
  const { site, pins, activateSite, unpinSite } = useSite();
  const { user, logout } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const active = moduleForPath(pathname);
  const suitabilitySection = pathname.startsWith("/suitability/")
    ? pathname.replace("/suitability/", "")
    : "feedstock";

  const headerRef = useRef<HTMLElement | null>(null);

  // Full-height map pages size themselves from the sticky header.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--desk-header", `${el.offsetHeight}px`);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const warmTool = (to: string) => {
    if (to !== "/") ensureDataset();
    prefetchRoute(to);
  };

  return (
    <div className="canopy-grain relative min-h-screen text-ink">
      <div className="canopy-contours pointer-events-none fixed inset-0 opacity-80" aria-hidden />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1760px] flex-col md:flex-row">
        <aside className="no-print z-30 flex w-full shrink-0 flex-col border-b border-line bg-[#f4faf6] px-2 py-3 md:sticky md:top-0 md:h-screen md:w-[220px] md:border-r md:border-b-0 md:px-3 md:py-5 xl:w-[268px]">
          <Link to="/" className="mb-4 flex items-center gap-2 px-1 sm:mb-6 sm:gap-3 sm:px-2">
            <img
              src={`${import.meta.env.BASE_URL}cienergy-mark.png`}
              alt="Cienergy"
              className="h-8 w-auto sm:h-9"
            />
            <div className="min-w-0">
              <div className="font-display text-[13px] font-semibold leading-tight tracking-tight text-navy sm:text-[15px]">
                Bioenergy Intelligence Platform
              </div>
              <div className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
                Cienergy
              </div>
            </div>
          </Link>

          <nav className="flex min-h-0 gap-1 overflow-x-auto pr-1 md:flex-1 md:flex-col md:overflow-y-auto md:overflow-x-hidden">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-xl px-2 py-2 text-sm text-navy/80 transition hover:bg-mist/80 hover:text-navy sm:gap-2.5 sm:px-3 sm:py-2.5",
                  isActive && "bg-mist font-semibold text-navy"
                )
              }
            >
              <Home className="h-4 w-4 shrink-0 opacity-80" />
              Home
            </NavLink>

            {PLATFORM_MODULES.map((mod) => {
              const Icon = MODULE_ICONS[mod.id as keyof typeof MODULE_ICONS];
              const selected = active?.id === mod.id;
              return (
                <div key={mod.id} className="shrink-0 pt-1 md:shrink">
                  <NavLink
                    to={mod.id === "feedstock" ? sectionHref(mod.to, search) : mod.to}
                    onMouseEnter={() => warmTool(mod.to)}
                    onFocus={() => warmTool(mod.to)}
                    className={() =>
                      cn(
                        "flex items-center gap-2 rounded-xl px-2 py-2 text-[13px] text-navy/80 transition hover:bg-mist/80 hover:text-navy sm:gap-2.5 sm:px-3 sm:text-sm",
                        selected && "bg-mist font-semibold text-navy"
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0 opacity-80" />
                    <span className="leading-snug">{mod.navLabel}</span>
                    {mod.pending ? (
                      <span className="ml-auto hidden text-[10px] font-semibold uppercase tracking-wide text-muted sm:inline">
                        Soon
                      </span>
                    ) : null}
                  </NavLink>
                  {selected && mod.sections.length > 1 ? (
                    <div className="mt-1 ml-3 hidden flex-col gap-0.5 border-l border-line/70 pl-2 md:flex sm:ml-4 sm:pl-3">
                      {mod.sections.map((section) => (
                        <NavLink
                          key={section.to}
                          to={sectionHref(section.to, search)}
                          onMouseEnter={() => warmTool(section.to)}
                          className={() =>
                            cn(
                              "rounded-lg px-2 py-1.5 text-xs text-muted hover:text-navy",
                              pathname === section.to && "bg-white font-semibold text-navy"
                            )
                          }
                        >
                          {section.label}
                        </NavLink>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>

          <div className="mt-3 flex items-center gap-2 border-t border-line/70 pt-3 md:mt-4 md:block md:space-y-3 md:pt-4">
            <div className="hidden px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted md:block">
              Business
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line/80 bg-white/70 p-1">
              <button
                type="button"
                className={cn(
                  "rounded-lg px-1 py-2 text-[11px] font-semibold sm:px-2 sm:text-xs",
                  mode === "cbg" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("cbg")}
              >
                CBG
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-lg px-1 py-2 text-[11px] font-semibold sm:px-2 sm:text-xs",
                  mode === "pellet" ? "bg-navy text-white" : "text-muted hover:text-navy"
                )}
                onClick={() => setMode("pellet")}
              >
                Pellets
              </button>
            </div>
            {meta ? (
              <div className="hidden px-1 text-[11px] text-muted sm:block">
                {meta.districtCount} districts · {meta.talukaCount ?? 0} talukas
              </div>
            ) : null}
            {user ? (
              <div className="ml-auto flex min-w-0 items-center gap-2 md:ml-0 md:border-t md:border-line/70 md:px-1 md:pt-3">
                <span
                  className="hidden min-w-0 flex-1 truncate text-[11px] font-medium text-navy md:block"
                  title={user.email}
                >
                  {user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line/80 bg-white/70 px-2 py-1.5 text-[11px] font-semibold text-muted transition hover:border-leaf/40 hover:text-navy"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header ref={headerRef} className="no-print sticky top-0 z-40 border-b border-line/60 bg-card/85 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 text-sm text-muted">
                {active ? (
                  <span className="font-semibold text-navy">{active.title}</span>
                ) : (
                  <span className="font-semibold text-navy">Home</span>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {pins.map((pin) => {
                  const id = siteId(pin);
                  const on = site ? siteId(site) === id : false;
                  return (
                    <span
                      key={id}
                      className={cn(
                        "inline-flex max-w-[220px] items-center gap-1 rounded-lg border px-2 py-1 text-xs",
                        on ? "border-navy bg-navy text-white" : "border-line/80 bg-white/80 text-navy"
                      )}
                    >
                      <button
                        type="button"
                        className="truncate font-medium"
                        title={`${pin.label}${pin.taluka ? `, ${pin.taluka}` : ""}, ${pin.district}, ${pin.state} · ${pin.radiusKm} km`}
                        onClick={() => {
                          activateSite(id);
                          if (pathname.startsWith("/suitability")) {
                            navigate(locationHref(pin, suitabilitySection));
                          }
                        }}
                      >
                        {pin.label} · {pin.radiusKm} km
                      </button>
                      <button
                        type="button"
                        aria-label={`Unpin ${pin.label}`}
                        className={cn("rounded p-0.5", on ? "hover:bg-white/15" : "hover:bg-mist")}
                        onClick={() => unpinSite(id)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
                {pins.length > 1 ? (
                  <Link to="/compare" className="text-xs font-semibold text-leaf">
                    Compare
                  </Link>
                ) : null}
              </div>

              <button
                type="button"
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line/80 bg-white/70 px-2 py-1.5 text-xs text-muted hover:text-navy"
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

            {active && active.sections.length > 1 ? (
              <div className="flex gap-1 overflow-x-auto border-t border-line/40 px-3 py-1.5">
                {active.sections.map((section) => (
                  <NavLink
                    key={section.to}
                    to={sectionHref(section.to, search)}
                    onMouseEnter={() => warmTool(section.to)}
                    className={() =>
                      cn(
                        "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs text-muted",
                        pathname === section.to && "bg-navy font-semibold text-white"
                      )
                    }
                  >
                    {section.label}
                  </NavLink>
                ))}
              </div>
            ) : null}
          </header>

          <main className="animate-fade min-w-0 flex-1 px-3 py-4 sm:px-4 sm:py-5 md:px-6 lg:px-8">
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
