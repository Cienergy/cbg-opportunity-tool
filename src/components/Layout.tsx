import { NavLink, Outlet, Link } from "react-router-dom";
import { Command, Leaf } from "lucide-react";
import { useData } from "../lib/DataContext";
import { CommandPalette } from "./CommandPalette";
import { FreshnessBadge } from "./ui";
import { cn } from "../lib/utils";

const links = [
  { to: "/scan", label: "Find", end: false },
  { to: "/district", label: "District", end: false },
  { to: "/catchment", label: "Catchment", end: false },
  { to: "/gas", label: "Gas", end: false },
  { to: "/compare", label: "Compare", end: false },
  { to: "/thresholds", label: "Settings", end: false },
];

export function Layout() {
  const { data, mode, setMode, compareIds } = useData();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="no-print sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-2.5">
          <Link to="/scan" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy text-white">
              <Leaf className="h-3.5 w-3.5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight text-navy">Canopy Desk</div>
              <div className="text-[10px] text-muted">
                {mode === "pellet" ? "Pellets mode" : "CBG mode"}
              </div>
            </div>
          </Link>

          <nav className="ml-1 hidden items-center gap-0.5 md:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-2.5 py-1.5 text-sm text-muted transition hover:bg-canvas hover:text-navy",
                    isActive && "bg-canvas font-medium text-navy"
                  )
                }
              >
                {l.label}
                {l.to === "/compare" && compareIds.length > 0 ? (
                  <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-navy px-1 text-[10px] text-white">
                    {compareIds.length}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <div className="flex rounded-lg border border-line bg-canvas/60 p-0.5">
              <button
                type="button"
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition",
                  mode === "cbg" ? "bg-navy text-white shadow-sm" : "text-muted"
                )}
                onClick={() => setMode("cbg")}
              >
                CBG
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition",
                  mode === "pellet" ? "bg-navy text-white shadow-sm" : "text-muted"
                )}
                onClick={() => setMode("pellet")}
              >
                Pellets
              </button>
            </div>
            <FreshnessBadge generatedAt={data?.generatedAt} />
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1.5 text-xs text-muted hover:bg-canvas"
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
        <div className="border-t border-line px-3 py-1.5 md:hidden">
          <div className="flex gap-1 overflow-x-auto">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    "whitespace-nowrap rounded-md px-2.5 py-1 text-xs text-muted",
                    isActive && "bg-canvas font-medium text-navy"
                  )
                }
              >
                {l.label}
                {l.to === "/compare" && compareIds.length > 0 ? ` (${compareIds.length})` : ""}
              </NavLink>
            ))}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-5">
        <Outlet />
      </main>
      <CommandPalette />
    </div>
  );
}
