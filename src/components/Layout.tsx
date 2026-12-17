import { NavLink, Outlet } from "react-router-dom";
import { Command, Leaf } from "lucide-react";
import { useData } from "../lib/DataContext";
import { CommandPalette } from "./CommandPalette";
import { FreshnessBadge } from "./ui";
import { cn } from "../lib/utils";

const links = [
  { to: "/scan", label: "1. Find location", end: false },
  { to: "/district", label: "2. District", end: false },
  { to: "/catchment", label: "3. Catchment", end: false },
  { to: "/gas", label: "Gas areas", end: false },
  { to: "/compare", label: "Compare", end: false },
  { to: "/thresholds", label: "Settings", end: false },
];

export function Layout() {
  const { data, mode, setMode } = useData();
  const modeLabel = mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas (CBG)";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="no-print sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy text-white">
              <Leaf className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-semibold text-navy">Canopy Desk</div>
              <div className="text-[11px] text-muted">Site selection · C–A–P–S</div>
            </div>
          </div>

          <nav className="ml-2 hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-canvas hover:text-navy",
                    isActive && "bg-canvas font-medium text-navy"
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <div className="flex items-center gap-2">
              <span className="hidden text-[11px] text-muted xl:inline">Business</span>
              <div className="flex rounded-lg border border-line p-0.5">
                <button
                  type="button"
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium",
                    mode === "cbg" ? "bg-navy text-white" : "text-muted"
                  )}
                  onClick={() => setMode("cbg")}
                >
                  CBG
                </button>
                <button
                  type="button"
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium",
                    mode === "pellet" ? "bg-navy text-white" : "text-muted"
                  )}
                  onClick={() => setMode("pellet")}
                >
                  Pellets
                </button>
              </div>
            </div>
            <FreshnessBadge generatedAt={data?.generatedAt} />
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:bg-canvas"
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
        <div className="border-t border-line bg-canvas/80 px-4 py-1.5">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <div>
              Scoring for <span className="font-medium text-navy">{modeLabel}</span>
              {mode === "cbg"
                ? " · competition = CBG plants · offtake = gas demand + pipeline"
                : " · competition = pellet / briquette units · offtake = industrial residue"}
            </div>
            <div className="hidden sm:block">
              {data
                ? `${data.meta.districtCount} districts · ${data.meta.talukaCount ?? 0} talukas`
                : "Loading…"}
            </div>
          </div>
        </div>
        <div className="border-t border-line px-4 py-2 lg:hidden">
          <div className="flex gap-1 overflow-x-auto">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs text-muted",
                    isActive && "bg-canvas font-medium text-navy"
                  )
                }
              >
                {l.label}
              </NavLink>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-4">
        <Outlet />
      </main>
      <CommandPalette />
    </div>
  );
}
